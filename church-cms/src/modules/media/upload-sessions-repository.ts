import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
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
  
    return twiggaSessions.insertUploadSessionTwigga(ctx, input);
}

export async function getUploadSession(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<UploadSessionRow | null> {
  
    const doc = await twiggaSessions.getUploadSessionTwigga(ctx, id);
    return doc ? fromTwiggaDoc(doc) : null;
}

export async function markChunkReceived(
  db: Db,
  ctx: Ctx,
  id: string,
  index: number,
  existing: number[],
) {
  
    return twiggaSessions.markChunkReceivedTwigga(ctx, id, index, existing);
}

export async function completeUploadSession(
  db: Db,
  ctx: Ctx,
  id: string,
  mediaAssetId: string,
) {
  
    await twiggaSessions.completeUploadSessionTwigga(ctx, id, mediaAssetId);
    return;
}

export async function failUploadSession(db: Db, ctx: Ctx, id: string) {
  
    await twiggaSessions.failUploadSessionTwigga(ctx, id);
    return;
}

export async function expireOpenSessions(db: Db, ctx: Ctx, now = new Date()) {
  
    return twiggaSessions.expireOpenSessionsTwigga(ctx, now);
}

export async function listExpiredSessionIds(
  db: Db,
  ctx: Ctx,
  ids: string[],
) {
  
    return twiggaSessions.listExpiredSessionIdsTwigga(ctx, ids);
}
