import { and, eq, inArray, isNull, lt } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { mediaUploadSessions } from './db-schema';

export async function insertUploadSession(
  db: Db,
  ctx: Ctx,
  input: {
    fileName: string;
    declaredContentType: string;
    totalBytes: number;
    chunkBytes: number;
    chunksTotal: number;
    expiresAt: Date;
  },
) {
  const id = newId();
  await db.insert(mediaUploadSessions).values({
    id,
    churchId: ctx.churchId,
    createdBy: ctx.actor.userAccountId,
    fileName: input.fileName,
    declaredContentType: input.declaredContentType,
    totalBytes: input.totalBytes,
    chunkBytes: input.chunkBytes,
    chunksTotal: input.chunksTotal,
    chunksReceived: [],
    status: 'open',
    expiresAt: input.expiresAt,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getUploadSession(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(mediaUploadSessions)
    .where(
      and(
        eq(mediaUploadSessions.id, id),
        eq(mediaUploadSessions.churchId, ctx.churchId),
        isNull(mediaUploadSessions.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function markChunkReceived(
  db: Db,
  ctx: Ctx,
  id: string,
  index: number,
  existing: number[],
) {
  const next = Array.from(new Set([...existing, index])).sort((a, b) => a - b);
  await db
    .update(mediaUploadSessions)
    .set({
      chunksReceived: next,
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(mediaUploadSessions.id, id),
        eq(mediaUploadSessions.churchId, ctx.churchId),
        eq(mediaUploadSessions.status, 'open'),
      ),
    );
  return next;
}

export async function completeUploadSession(
  db: Db,
  ctx: Ctx,
  id: string,
  mediaAssetId: string,
) {
  await db
    .update(mediaUploadSessions)
    .set({
      status: 'completed',
      mediaAssetId,
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(mediaUploadSessions.id, id),
        eq(mediaUploadSessions.churchId, ctx.churchId),
      ),
    );
}

export async function failUploadSession(db: Db, ctx: Ctx, id: string) {
  await db
    .update(mediaUploadSessions)
    .set({
      status: 'failed',
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(mediaUploadSessions.id, id),
        eq(mediaUploadSessions.churchId, ctx.churchId),
      ),
    );
}

export async function expireOpenSessions(db: Db, ctx: Ctx, now = new Date()) {
  const expired = await db
    .update(mediaUploadSessions)
    .set({
      status: 'expired',
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(mediaUploadSessions.churchId, ctx.churchId),
        eq(mediaUploadSessions.status, 'open'),
        lt(mediaUploadSessions.expiresAt, now),
      ),
    )
    .returning();
  return expired.map((r) => r.id);
}

export async function listExpiredSessionIds(
  db: Db,
  ctx: Ctx,
  ids: string[],
) {
  if (ids.length === 0) return [] as string[];
  const rows = await db
    .select({ id: mediaUploadSessions.id })
    .from(mediaUploadSessions)
    .where(
      and(
        eq(mediaUploadSessions.churchId, ctx.churchId),
        inArray(mediaUploadSessions.id, ids),
        inArray(mediaUploadSessions.status, ['expired', 'failed', 'completed']),
      ),
    );
  return rows.map((r) => r.id);
}
