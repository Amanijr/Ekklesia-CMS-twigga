import { Readable } from 'node:stream';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { notFound, validationFailed } from '@/platform/errors';
import { newId } from '@/platform/db/ids';
import { assertCanReadMedia, assertCanUploadMedia } from './policies';
import { getMediaStorage } from './storage';
import { parseRangeHeader } from './range';
import * as repo from './repository';

export type MediaVariantSize = 'thumb' | 'card' | 'full';

interface MediaVariantsMeta {
  thumb?: string;
  card?: string;
  full?: string;
}

function variantStorageKey(
  metadata: Record<string, unknown> | null | undefined,
  size: MediaVariantSize | undefined,
): string | null {
  if (!size || !metadata) return null;
  const variants = metadata.variants;
  if (!variants || typeof variants !== 'object' || Array.isArray(variants)) {
    return null;
  }
  const key = (variants as MediaVariantsMeta)[size];
  return typeof key === 'string' && key.length > 0 ? key : null;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const FINANCE_ATTACHMENT_TYPES = new Set([
  ...ALLOWED_IMAGE_TYPES,
  'application/pdf',
]);

/** Keep under Vercel’s ~4.5MB serverless request body cap. */
const MAX_BYTES = 4 * 1024 * 1024;

function extensionFor(contentType: string): string {
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/webp') return 'webp';
  if (contentType === 'image/gif') return 'gif';
  if (contentType === 'application/pdf') return 'pdf';
  return 'jpg';
}

export async function uploadMedia(
  ctx: Ctx,
  input: {
    bytes: Buffer;
    contentType: string;
    kind?: string;
  },
) {
  const kind = input.kind?.trim() || 'event_poster';
  assertCanUploadMedia(ctx, kind);
  const pastoralDocKinds = new Set([
    'pastoral_attachment',
    'pastoral_cover',
  ]);
  const allowedTypes = pastoralDocKinds.has(kind) || kind === 'finance_attachment'
    ? FINANCE_ATTACHMENT_TYPES
    : ALLOWED_IMAGE_TYPES;
  if (!allowedTypes.has(input.contentType)) {
    throw validationFailed([
      {
        field: 'file',
        code: 'unsupported_type',
        message:
          pastoralDocKinds.has(kind) || kind === 'finance_attachment'
            ? 'Only JPEG, PNG, WebP, GIF, or PDF files are allowed'
            : 'Only JPEG, PNG, WebP, or GIF images are allowed',
      },
    ]);
  }
  if (input.bytes.byteLength === 0 || input.bytes.byteLength > MAX_BYTES) {
    throw validationFailed([
      {
        field: 'file',
        code: 'invalid_size',
        message: 'File must be between 1 byte and 4MB',
      },
    ]);
  }

  const id = newId();
  const ext = extensionFor(input.contentType);
  const storageKey = `${ctx.churchId}/${kind}/${id}.${ext}`;
  await getMediaStorage().put(storageKey, input.bytes, {
    contentType: input.contentType,
  });

  const db = getDb();
  const isImage = ALLOWED_IMAGE_TYPES.has(input.contentType);
  const mediaId = await repo.insertMediaAsset(db, ctx, {
    id,
    storageKey,
    contentType: input.contentType,
    byteSize: input.bytes.byteLength,
    kind,
    processingStatus: isImage ? 'processing' : 'ready',
  });

  if (isImage) {
    const { applyImagePipelineToAsset } = await import('./apply-image-pipeline');
    const pipeline = await applyImagePipelineToAsset(db, ctx, {
      assetId: mediaId,
      storageKey,
      bytes: input.bytes,
      contentType: input.contentType,
      existingMetadata: {},
    });
    if (!pipeline.ok) {
      console.error('media image pipeline failed', {
        assetId: mediaId,
        error: pipeline.error,
      });
    }
  }

  await writeAudit(db, ctx, {
    action: 'media.uploaded',
    entityType: 'media_asset',
    entityId: mediaId,
    metadata: {
      kind,
      contentType: input.contentType,
      byteSize: input.bytes.byteLength,
    },
  });

  const row = await repo.getMediaAsset(db, ctx, mediaId);
  return {
    id: mediaId,
    contentType: row?.contentType ?? input.contentType,
    byteSize: row?.byteSize ?? input.bytes.byteLength,
    kind,
    url: `/api/v1/media/${mediaId}/content`,
  };
}

export async function getMediaContent(ctx: Ctx, mediaId: string) {
  assertCanReadMedia(ctx);
  const db = getDb();
  const row = await repo.getMediaAsset(db, ctx, mediaId);
  if (!row) throw notFound();
  const bytes = await getMediaStorage().get(row.storageKey);
  return {
    bytes,
    contentType: row.contentType ?? 'application/octet-stream',
    byteSize: row.byteSize ?? bytes.byteLength,
  };
}

/**
 * Stream media bytes with optional HTTP Range and image variant selection.
 * A requested `size` that has no variant is 404 — never the original on lists.
 * Omitting `size` still serves the stored original (staff download / edit).
 */
export async function getMediaStream(
  ctx: Ctx,
  mediaId: string,
  opts: {
    rangeHeader?: string | null;
    size?: MediaVariantSize;
  } = {},
): Promise<
  | {
      kind: 'stream';
      stream: ReadableStream<Uint8Array>;
      contentType: string;
      totalSize: number;
      start: number;
      end: number;
      partial: boolean;
    }
  | {
      kind: 'unsatisfiable';
      totalSize: number;
      contentType: string;
    }
> {
  assertCanReadMedia(ctx);
  const db = getDb();
  const row = await repo.getMediaAsset(db, ctx, mediaId);
  if (!row) throw notFound();

  const variantKey = variantStorageKey(
    row.metadata as Record<string, unknown> | null,
    opts.size,
  );
  if (opts.size && !variantKey) throw notFound();
  const storageKey = variantKey ?? row.storageKey;
  const storage = getMediaStorage();
  const { size: totalSize } = await storage.stat(storageKey);

  const contentType =
    variantKey != null
      ? 'image/webp'
      : (row.contentType ?? 'application/octet-stream');

  const parsed = parseRangeHeader(opts.rangeHeader, totalSize);
  if (parsed === 'unsatisfiable') {
    return { kind: 'unsatisfiable', totalSize, contentType };
  }

  const start = parsed?.start ?? 0;
  const end = parsed?.end ?? totalSize - 1;
  const nodeStream = await storage.openReadStream(storageKey, { start, end });
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

  return {
    kind: 'stream',
    stream: webStream,
    contentType,
    totalSize,
    start,
    end,
    partial: parsed != null,
  };
}

export async function getMediaMeta(ctx: Ctx, mediaId: string) {
  assertCanReadMedia(ctx);
  const row = await repo.getMediaAsset(getDb(), ctx, mediaId);
  if (!row) throw notFound();
  return {
    id: row.id,
    contentType: row.contentType,
    byteSize: row.byteSize,
    kind: row.kind,
    url: `/api/v1/media/${row.id}/content`,
  };
}

/**
 * Soft-delete a media asset and remove its blob. Missing rows are ignored
 * (idempotent) so callers can safely retire a replaced person photo.
 */
export async function retireMediaAsset(ctx: Ctx, mediaId: string) {
  const storageKey = await repo.softDeleteMediaAsset(getDb(), ctx, mediaId);
  if (!storageKey) return;
  await getMediaStorage().delete(storageKey);
  await writeAudit(getDb(), ctx, {
    action: 'media.retired',
    entityType: 'media_asset',
    entityId: mediaId,
  });
}
