import { and, eq, inArray, isNull, lt } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { getEnv } from '@/platform/config/env';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { mediaUploadSessions } from './db-schema';
import * as twiggaSessions from './upload-sessions-twigga';

/** Shape shared by Postgres rows and Twigga-mapped sessions. */
export type UploadSessionRow = {
  id: string;
  churchId: string;
  createdBy: string;
  fileName: string;
  declaredContentType: string;
  totalBytes: number;
  chunkBytes: number;
  chunksTotal: number;
  chunksReceived: number[];
  status: string;
  mediaAssetId: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
  updatedBy: string | null;
  deletedAt: Date | null;
};

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

function fromTwiggaDoc(
  doc: twiggaSessions.UploadSessionDoc,
): UploadSessionRow {
  return {
    id: doc.id,
    churchId: doc.churchId,
    createdBy: doc.createdBy,
    fileName: doc.fileName,
    declaredContentType: doc.declaredContentType,
    totalBytes: doc.totalBytes,
    chunkBytes: doc.chunkBytes,
    chunksTotal: doc.chunksTotal,
    chunksReceived: doc.chunksReceived,
    status: doc.status,
    mediaAssetId: doc.mediaAssetId,
    expiresAt: new Date(doc.expiresAt),
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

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
  if (useTwiggaDocs()) {
    return twiggaSessions.insertUploadSessionTwigga(ctx, input);
  }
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

export async function getUploadSession(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<UploadSessionRow | null> {
  if (useTwiggaDocs()) {
    const doc = await twiggaSessions.getUploadSessionTwigga(ctx, id);
    return doc ? fromTwiggaDoc(doc) : null;
  }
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
  return (row as UploadSessionRow | undefined) ?? null;
}

export async function markChunkReceived(
  db: Db,
  ctx: Ctx,
  id: string,
  index: number,
  existing: number[],
) {
  if (useTwiggaDocs()) {
    return twiggaSessions.markChunkReceivedTwigga(ctx, id, index, existing);
  }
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
  if (useTwiggaDocs()) {
    await twiggaSessions.completeUploadSessionTwigga(ctx, id, mediaAssetId);
    return;
  }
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
  if (useTwiggaDocs()) {
    await twiggaSessions.failUploadSessionTwigga(ctx, id);
    return;
  }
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
  if (useTwiggaDocs()) {
    return twiggaSessions.expireOpenSessionsTwigga(ctx, now);
  }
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
  if (useTwiggaDocs()) {
    return twiggaSessions.listExpiredSessionIdsTwigga(ctx, ids);
  }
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
