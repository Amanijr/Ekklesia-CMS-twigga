import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const COLLECTION = 'media_assets';

export type MediaAssetDoc = {
  id: string;
  churchId: string | null;
  storageKey: string;
  contentType: string | null;
  byteSize: number | null;
  kind: string;
  originalFileName: string | null;
  contentSha256: string | null;
  widthPx: number | null;
  heightPx: number | null;
  durationSeconds: number | null;
  processingStatus: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asMeta(v: unknown): Record<string, unknown> {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  return {};
}

export function toMediaAssetDoc(
  fields: Record<string, unknown>,
): MediaAssetDoc {
  return {
    id: String(fields.id),
    churchId: asString(fields.churchId),
    storageKey: String(fields.storageKey),
    contentType: asString(fields.contentType),
    byteSize: asNumber(fields.byteSize),
    kind: String(fields.kind ?? 'file'),
    originalFileName: asString(fields.originalFileName),
    contentSha256: asString(fields.contentSha256),
    widthPx: asNumber(fields.widthPx),
    heightPx: asNumber(fields.heightPx),
    durationSeconds: asNumber(fields.durationSeconds),
    processingStatus: String(fields.processingStatus ?? 'ready'),
    metadata: asMeta(fields.metadata),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function mediaAssetRowFromDoc(doc: MediaAssetDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    storageKey: doc.storageKey,
    contentType: doc.contentType,
    byteSize: doc.byteSize,
    kind: doc.kind,
    originalFileName: doc.originalFileName,
    contentSha256: doc.contentSha256,
    widthPx: doc.widthPx,
    heightPx: doc.heightPx,
    durationSeconds: doc.durationSeconds,
    processingStatus: doc.processingStatus,
    metadata: doc.metadata,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

async function loadAsset(ctx: Ctx, id: string): Promise<MediaAssetDoc | null> {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toMediaAssetDoc(fields);
}

export async function insertMediaAssetTwigga(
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
  const now = new Date().toISOString();
  const doc: MediaAssetDoc = {
    id,
    churchId: ctx.churchId,
    storageKey: input.storageKey,
    contentType: input.contentType,
    byteSize: input.byteSize,
    kind: input.kind,
    originalFileName: input.originalFileName ?? null,
    contentSha256: input.contentSha256 ?? null,
    widthPx: input.widthPx ?? null,
    heightPx: input.heightPx ?? null,
    durationSeconds: input.durationSeconds ?? null,
    processingStatus: input.processingStatus ?? 'ready',
    metadata: input.metadata ?? {},
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), id, { ...doc });
  return id;
}

export async function getMediaAssetTwigga(ctx: Ctx, id: string) {
  const doc = await loadAsset(ctx, id);
  return doc ? mediaAssetRowFromDoc(doc) : null;
}

/**
 * Twigga equality filters are not reliable (a non-matching query still
 * returns the first page). Always compare the hash in memory, or a new
 * upload is attached to an older asset and posts show the wrong image.
 */
export function mediaFieldsMatchSha256(
  fields: Record<string, unknown>,
  sha256: string,
  kinds?: string[],
): boolean {
  if (fields.deletedAt) return false;
  if (String(fields.contentSha256 ?? '') !== sha256) return false;
  if (kinds?.length && !kinds.includes(String(fields.kind ?? ''))) return false;
  return true;
}

export async function findMediaBySha256Twigga(
  ctx: Ctx,
  sha256: string,
  kinds?: string[],
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [{ fieldPath: 'contentSha256', op: '==', value: sha256 }],
    limit: 500,
  });
  for (const row of rows) {
    if (!mediaFieldsMatchSha256(row.fields, sha256, kinds)) continue;
    assertTenantDoc(ctx, row.fields);
    return mediaAssetRowFromDoc(toMediaAssetDoc(row.fields));
  }
  return null;
}

export async function listMediaAssetsTwigga(
  ctx: Ctx,
  opts: {
    kinds?: string[];
    q?: string;
    limit?: number;
  },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), { limit: 500 });
  const needle = opts.q?.trim().toLowerCase() ?? '';
  const docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMediaAssetDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .filter((d) => (opts.kinds?.length ? opts.kinds.includes(d.kind) : true))
    .filter((d) => {
      if (!needle) return true;
      const hay = [
        d.originalFileName ?? '',
        d.kind,
        d.contentType ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return docs.slice(0, opts.limit ?? 50).map(mediaAssetRowFromDoc);
}

export async function updateMediaAssetTwigga(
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
  const current = await loadAsset(ctx, id);
  if (!current) return null;
  const next: MediaAssetDoc = {
    ...current,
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
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  };
  await twiggaSetDocument(path(ctx.churchId), id, { ...next });
  return mediaAssetRowFromDoc(next);
}

export async function softDeleteMediaAssetTwigga(ctx: Ctx, id: string) {
  const current = await loadAsset(ctx, id);
  if (!current) return null;
  await twiggaSetDocument(path(ctx.churchId), id, {
    ...current,
    deletedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
  return current.storageKey;
}
