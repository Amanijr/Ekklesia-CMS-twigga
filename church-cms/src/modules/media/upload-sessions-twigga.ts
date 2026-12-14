import type { Ctx } from '@/platform/auth';
import { newId } from '@/platform/db/ids';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const COLLECTION = 'media_upload_sessions';

export type UploadSessionDoc = {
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
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  deletedAt: string | null;
};

function collectionPath(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function toRow(fields: Record<string, unknown>): UploadSessionDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    createdBy: String(fields.createdBy),
    fileName: String(fields.fileName),
    declaredContentType: String(fields.declaredContentType),
    totalBytes: Number(fields.totalBytes),
    chunkBytes: Number(fields.chunkBytes),
    chunksTotal: Number(fields.chunksTotal),
    chunksReceived: Array.isArray(fields.chunksReceived)
      ? fields.chunksReceived.map((n) => Number(n))
      : [],
    status: String(fields.status),
    mediaAssetId:
      typeof fields.mediaAssetId === 'string' ? fields.mediaAssetId : null,
    expiresAt: String(fields.expiresAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    updatedBy: typeof fields.updatedBy === 'string' ? fields.updatedBy : null,
    deletedAt: typeof fields.deletedAt === 'string' ? fields.deletedAt : null,
  };
}

export async function insertUploadSessionTwigga(
  ctx: Ctx,
  input: {
    fileName: string;
    declaredContentType: string;
    totalBytes: number;
    chunkBytes: number;
    chunksTotal: number;
    expiresAt: Date;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: UploadSessionDoc = {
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
    mediaAssetId: null,
    expiresAt: input.expiresAt.toISOString(),
    createdAt: now,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(collectionPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function getUploadSessionTwigga(
  ctx: Ctx,
  id: string,
): Promise<UploadSessionDoc | null> {
  const fields = await twiggaGetDocument(collectionPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toRow(fields);
}

export async function markChunkReceivedTwigga(
  ctx: Ctx,
  id: string,
  index: number,
  existing: number[],
): Promise<number[]> {
  const current = await getUploadSessionTwigga(ctx, id);
  if (!current || current.status !== 'open') return existing;
  const next = Array.from(new Set([...existing, index])).sort((a, b) => a - b);
  await twiggaSetDocument(collectionPath(ctx.churchId), id, {
    ...current,
    chunksReceived: next,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
  return next;
}

export async function completeUploadSessionTwigga(
  ctx: Ctx,
  id: string,
  mediaAssetId: string,
): Promise<void> {
  const current = await getUploadSessionTwigga(ctx, id);
  if (!current) return;
  await twiggaSetDocument(collectionPath(ctx.churchId), id, {
    ...current,
    status: 'completed',
    mediaAssetId,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function failUploadSessionTwigga(
  ctx: Ctx,
  id: string,
): Promise<void> {
  const current = await getUploadSessionTwigga(ctx, id);
  if (!current) return;
  await twiggaSetDocument(collectionPath(ctx.churchId), id, {
    ...current,
    status: 'failed',
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function expireOpenSessionsTwigga(
  ctx: Ctx,
  now = new Date(),
): Promise<string[]> {
  const rows = await twiggaQueryDocuments(collectionPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'open' }],
    limit: 100,
  });
  const expiredIds: string[] = [];
  const nowMs = now.getTime();
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    const expiresAt = String(row.fields.expiresAt ?? '');
    if (!expiresAt || Date.parse(expiresAt) >= nowMs) continue;
    const current = toRow(row.fields);
    await twiggaSetDocument(collectionPath(ctx.churchId), current.id, {
      ...current,
      status: 'expired',
      updatedAt: now.toISOString(),
      updatedBy: ctx.actor.userAccountId,
    });
    expiredIds.push(current.id);
  }
  return expiredIds;
}

export async function listExpiredSessionIdsTwigga(
  ctx: Ctx,
  ids: string[],
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await mapWithConcurrency(ids, (id) =>
    getUploadSessionTwigga(ctx, id),
  );
  const found: string[] = [];
  for (const row of rows) {
    if (!row) continue;
    if (['expired', 'failed', 'completed'].includes(row.status)) {
      found.push(row.id);
    }
  }
  return found;
}
