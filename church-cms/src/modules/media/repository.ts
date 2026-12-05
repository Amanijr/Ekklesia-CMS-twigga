import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { mediaAssets } from '@/modules/platform/db-schema';

export async function insertMediaAsset(
  db: Db,
  ctx: Ctx,
  input: {
    id?: string;
    storageKey: string;
    contentType: string;
    byteSize: number;
    kind: string;
    originalFileName?: string | null;
    contentSha256?: string | null;
    widthPx?: number | null;
    heightPx?: number | null;
    durationSeconds?: number | null;
    processingStatus?: string;
    metadata?: Record<string, unknown>;
  },
) {
  const id = input.id ?? newId();
  await db.insert(mediaAssets).values({
    id,
    churchId: ctx.churchId,
    storageKey: input.storageKey,
    contentType: input.contentType,
    byteSize: input.byteSize,
    kind: input.kind,
    originalFileName: input.originalFileName,
    contentSha256: input.contentSha256,
    widthPx: input.widthPx,
    heightPx: input.heightPx,
    durationSeconds: input.durationSeconds,
    processingStatus: input.processingStatus ?? 'ready',
    metadata: input.metadata ?? {},
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getMediaAsset(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, id),
        eq(mediaAssets.churchId, ctx.churchId),
        isNull(mediaAssets.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function findMediaBySha256(
  db: Db,
  ctx: Ctx,
  sha256: string,
  kinds?: string[],
) {
  const conditions = [
    eq(mediaAssets.churchId, ctx.churchId),
    eq(mediaAssets.contentSha256, sha256),
    isNull(mediaAssets.deletedAt),
  ];
  if (kinds?.length) conditions.push(inArray(mediaAssets.kind, kinds));
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

export async function listMediaAssets(
  db: Db,
  ctx: Ctx,
  opts: {
    kinds?: string[];
    q?: string;
    limit?: number;
  },
) {
  const conditions = [
    eq(mediaAssets.churchId, ctx.churchId),
    isNull(mediaAssets.deletedAt),
  ];
  if (opts.kinds?.length) conditions.push(inArray(mediaAssets.kind, opts.kinds));
  if (opts.q?.trim()) {
    const like = `%${opts.q.trim()}%`;
    conditions.push(
      or(
        ilike(mediaAssets.originalFileName, like),
        ilike(mediaAssets.kind, like),
        sql`${mediaAssets.contentType} ilike ${like}`,
      )!,
    );
  }
  return db
    .select()
    .from(mediaAssets)
    .where(and(...conditions))
    .orderBy(desc(mediaAssets.createdAt))
    .limit(opts.limit ?? 50);
}

export async function updateMediaAsset(
  db: Db,
  ctx: Ctx,
  id: string,
  patch: {
    contentType?: string;
    byteSize?: number;
    widthPx?: number | null;
    heightPx?: number | null;
    durationSeconds?: number | null;
    processingStatus?: string;
    metadata?: Record<string, unknown>;
    contentSha256?: string | null;
  },
) {
  const [row] = await db
    .update(mediaAssets)
    .set({
      ...(patch.contentType !== undefined
        ? { contentType: patch.contentType }
        : {}),
      ...(patch.byteSize !== undefined ? { byteSize: patch.byteSize } : {}),
      ...(patch.widthPx !== undefined ? { widthPx: patch.widthPx } : {}),
      ...(patch.heightPx !== undefined ? { heightPx: patch.heightPx } : {}),
      ...(patch.durationSeconds !== undefined
        ? { durationSeconds: patch.durationSeconds }
        : {}),
      ...(patch.processingStatus !== undefined
        ? { processingStatus: patch.processingStatus }
        : {}),
      ...(patch.metadata !== undefined ? { metadata: patch.metadata } : {}),
      ...(patch.contentSha256 !== undefined
        ? { contentSha256: patch.contentSha256 }
        : {}),
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(mediaAssets.id, id),
        eq(mediaAssets.churchId, ctx.churchId),
        isNull(mediaAssets.deletedAt),
      ),
    )
    .returning();
  return row ?? null;
}

/** Soft-delete a media row owned by this church. Returns the storage key if found. */
export async function softDeleteMediaAsset(db: Db, ctx: Ctx, id: string) {
  const existing = await getMediaAsset(db, ctx, id);
  if (!existing) return null;
  await db
    .update(mediaAssets)
    .set({
      deletedAt: new Date(),
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(eq(mediaAssets.id, id));
  return existing.storageKey;
}
