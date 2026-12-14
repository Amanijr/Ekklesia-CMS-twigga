import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  twiggaDeleteDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { toListMedia } from './post-mappers';
import type { MemberFeedItem, MemberFeedSource } from './feed-types';

const COLLECTION = 'member_feed';

export function memberFeedCardId(
  source: MemberFeedSource | string,
  sourceId: string,
): string {
  return `${source}_${sourceId}`;
}

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

export function toListFeedItem(item: MemberFeedItem): MemberFeedItem {
  return {
    ...item,
    media: toListMedia(item.media),
    coverUrl: item.coverUrl
      ? item.coverUrl.includes('?size=')
        ? item.coverUrl.replace(/size=\w+/, 'size=card')
        : `${item.coverUrl}?size=card`
      : item.media.find((m) => m.kind === 'image')?.url ?? null,
  };
}

export async function upsertMemberFeedCard(
  ctx: Ctx,
  item: MemberFeedItem,
): Promise<void> {
  if (!ctx.churchId) return;
  const listItem = toListFeedItem(item);
  await twiggaSetDocument(
    path(ctx.churchId),
    memberFeedCardId(item.source, item.sourceId),
    {
      churchId: ctx.churchId,
      source: item.source,
      sourceId: item.sourceId,
      publishedAt: item.publishedAt,
      item: listItem,
    },
  );
}

export async function deleteMemberFeedCard(
  ctx: Ctx,
  source: string,
  sourceId: string,
): Promise<void> {
  if (!ctx.churchId) return;
  await twiggaDeleteDocument(
    path(ctx.churchId),
    memberFeedCardId(source, sourceId),
  );
}

export async function listMemberFeedCards(
  ctx: Ctx,
  limit: number,
): Promise<MemberFeedItem[]> {
  if (!ctx.churchId) return [];
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    orderBy: [{ fieldPath: 'publishedAt', direction: 'DESCENDING' }],
    limit: Math.min(Math.max(limit * 3, 20), 80),
  });
  const items: MemberFeedItem[] = [];
  for (const row of rows) {
    const fields = row.fields;
    if (fields.churchId !== ctx.churchId) continue;
    const raw = fields.item;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    items.push(toListFeedItem(raw as MemberFeedItem));
  }
  items.sort((a, b) => {
    const byTime = b.publishedAt.localeCompare(a.publishedAt);
    if (byTime !== 0) return byTime;
    return b.sourceId.localeCompare(a.sourceId);
  });
  return items;
}

export async function syncMemberFeedCard(
  ctx: Ctx,
  source: MemberFeedSource,
  sourceId: string,
): Promise<void> {
  try {
    const { assembleMemberFeedCandidates } = await import('./feed');
    const candidates = await assembleMemberFeedCandidates(ctx);
    const item = candidates.find(
      (c) => c.source === source && c.sourceId === sourceId,
    );
    if (!item) {
      await deleteMemberFeedCard(ctx, source, sourceId);
      return;
    }
    await upsertMemberFeedCard(ctx, item);
  } catch {
    /* feed write must not fail publish */
  }
}

export async function backfillMemberFeedCards(ctx: Ctx): Promise<number> {
  const { assembleMemberFeedCandidates } = await import('./feed');
  const candidates = await assembleMemberFeedCandidates(ctx);
  for (const item of candidates) {
    await upsertMemberFeedCard(ctx, item);
  }
  return candidates.length;
}
