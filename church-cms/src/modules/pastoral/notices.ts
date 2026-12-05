import { and, desc, eq, isNull, notExists, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { forbidden, notFound } from '@/platform/errors';
import { communicationPreferences } from '@/modules/messaging/db-schema';
import {
  pastoralContents,
  pastoralPublicationNotices,
  pastoralPublicationReads,
} from './db-schema';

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
  const db = getDb();
  const publishedAt = content.publishedAt ?? new Date();
  const [existing] = await db
    .select()
    .from(pastoralPublicationNotices)
    .where(
      and(
        eq(pastoralPublicationNotices.churchId, ctx.churchId),
        eq(pastoralPublicationNotices.contentId, content.id),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(pastoralPublicationNotices)
      .set({
        title: content.title,
        summary: content.summary,
        publishedAt,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(pastoralPublicationNotices.id, existing.id));
    return;
  }

  await db.insert(pastoralPublicationNotices).values({
    id: newId(),
    churchId: ctx.churchId,
    contentId: content.id,
    title: content.title,
    summary: content.summary,
    publishedAt,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listUnreadPastoralNotices(ctx: Ctx, limit = 20) {
  const personId = requirePersonId(ctx);
  const db = getDb();

  const prefs = await db
    .select()
    .from(communicationPreferences)
    .where(
      and(
        eq(communicationPreferences.churchId, ctx.churchId),
        eq(communicationPreferences.personId, personId),
        isNull(communicationPreferences.deletedAt),
      ),
    )
    .limit(1);
  if (prefs[0] && prefs[0].pastoralOptIn === false) {
    return [];
  }

  const rows = await db
    .select({
      notice: pastoralPublicationNotices,
      contentType: pastoralContents.contentType,
    })
    .from(pastoralPublicationNotices)
    .innerJoin(
      pastoralContents,
      eq(pastoralContents.id, pastoralPublicationNotices.contentId),
    )
    .where(
      and(
        eq(pastoralPublicationNotices.churchId, ctx.churchId),
        isNull(pastoralPublicationNotices.deletedAt),
        eq(pastoralContents.status, 'published'),
        notExists(
          db
            .select({ one: sql`1` })
            .from(pastoralPublicationReads)
            .where(
              and(
                eq(
                  pastoralPublicationReads.noticeId,
                  pastoralPublicationNotices.id,
                ),
                eq(pastoralPublicationReads.personId, personId),
                isNull(pastoralPublicationReads.deletedAt),
              ),
            ),
        ),
      ),
    )
    .orderBy(desc(pastoralPublicationNotices.publishedAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.notice.id,
    contentId: r.notice.contentId,
    contentType: r.contentType,
    title: r.notice.title,
    summary: r.notice.summary,
    publishedAt: r.notice.publishedAt.toISOString(),
    href: `/spiritual-growth/${r.notice.contentId}`,
    source: 'pastoral' as const,
  }));
}

export async function countUnreadPastoralNotices(ctx: Ctx): Promise<number> {
  const items = await listUnreadPastoralNotices(ctx, 100);
  return items.length;
}

export async function markPastoralNoticeRead(ctx: Ctx, noticeId: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const [notice] = await db
    .select()
    .from(pastoralPublicationNotices)
    .where(
      and(
        eq(pastoralPublicationNotices.churchId, ctx.churchId),
        eq(pastoralPublicationNotices.id, noticeId),
        isNull(pastoralPublicationNotices.deletedAt),
      ),
    )
    .limit(1);
  if (!notice) throw notFound();

  const [existing] = await db
    .select()
    .from(pastoralPublicationReads)
    .where(
      and(
        eq(pastoralPublicationReads.noticeId, noticeId),
        eq(pastoralPublicationReads.personId, personId),
      ),
    )
    .limit(1);

  if (existing) {
    if (existing.deletedAt) {
      await db
        .update(pastoralPublicationReads)
        .set({
          deletedAt: null,
          readAt: new Date(),
          updatedBy: ctx.actor.userAccountId,
          updatedAt: new Date(),
        })
        .where(eq(pastoralPublicationReads.id, existing.id));
    }
    return { read: true };
  }

  await db.insert(pastoralPublicationReads).values({
    id: newId(),
    churchId: ctx.churchId,
    noticeId,
    personId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return { read: true };
}
