import type { Ctx } from '@/platform/auth';
import { newId } from '@/platform/db/ids';
import { forbidden, notFound } from '@/platform/errors';

function requirePersonId(ctx: Ctx): string {
  if (!ctx.actor.personId) throw forbidden();
  return ctx.actor.personId;
}

/** Create (or refresh) an in-app publication notice after content goes live. */
export async function recordPublicationNotice(
  ctx: Ctx,
  content: {
    id: string;
    title: string;
    summary: string | null;
    publishedAt: Date | null;
    showInHome: boolean;
  },
): Promise<void> {
  if (!content.showInHome) return;
  
    const tw = await import('./leftovers-twigga');
    const existing = (await tw.listNoticesTwigga(ctx)).find(
      (n) => String(n.contentId) === content.id,
    );
    const publishedAt = (content.publishedAt ?? new Date()).toISOString();
    const now = new Date().toISOString();
    if (existing) {
      await tw.saveNoticeTwigga(ctx, {
        ...existing,
        title: content.title,
        summary: content.summary,
        publishedAt,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
      });
      return;
    }
    await tw.saveNoticeTwigga(ctx, {
      id: newId(),
      churchId: ctx.churchId,
      contentId: content.id,
      title: content.title,
      summary: content.summary,
      publishedAt,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
    return;
}

export async function listUnreadPastoralNotices(ctx: Ctx, limit = 20) {
  const personId = requirePersonId(ctx);
  
    const tw = await import('./leftovers-twigga');
    const { getPastoralContentTwigga } = await import('./repository-twigga');
    const prefs = await tw.getPreferenceTwigga(ctx, personId);
    if (prefs && prefs.pastoralOptIn === false) return [];
    const reads = await tw.listReadsTwigga(ctx, personId);
    const readIds = new Set(
      reads
        .filter((r) => !r.deletedAt)
        .map((r) => String(r.noticeId)),
    );
    const notices = (await tw.listNoticesTwigga(ctx))
      .filter((n) => !n.deletedAt && !readIds.has(String(n.id)))
      .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
    const out = [];
    for (const notice of notices) {
      const content = await getPastoralContentTwigga(ctx, String(notice.contentId));
      if (!content || content.status !== 'published') continue;
      out.push({
        id: String(notice.id),
        contentId: String(notice.contentId),
        contentType: content.contentType,
        title: String(notice.title ?? ''),
        summary: typeof notice.summary === 'string' ? notice.summary : null,
        publishedAt: new Date(String(notice.publishedAt)).toISOString(),
        href: `/spiritual-growth/${String(notice.contentId)}`,
        source: 'pastoral' as const,
      });
      if (out.length >= limit) break;
    }
    return out;
}

export async function countUnreadPastoralNotices(ctx: Ctx): Promise<number> {
  const items = await listUnreadPastoralNotices(ctx, 100);
  return items.length;
}

export async function markPastoralNoticeRead(ctx: Ctx, noticeId: string) {
  const personId = requirePersonId(ctx);
  const tw = await import('./leftovers-twigga');
  const notice = await tw.getNoticeTwigga(ctx, noticeId);
  if (!notice) throw notFound();
  const reads = await tw.listReadsTwigga(ctx, personId);
  const existing = reads.find((r) => String(r.noticeId) === noticeId);
  const now = new Date().toISOString();
  if (existing) {
    if (existing.deletedAt) {
      await tw.saveReadTwigga(ctx, {
        ...existing,
        deletedAt: null,
        readAt: now,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
      });
    }
    return { read: true };
  }
  await tw.saveReadTwigga(ctx, {
    id: newId(),
    churchId: ctx.churchId,
    noticeId,
    personId,
    readAt: now,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return { read: true };
}
