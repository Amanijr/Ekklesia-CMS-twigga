import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { newId } from '@/platform/db/ids';
import { validationFailed } from '@/platform/errors';
import {
  findMediaBySha256,
  getMediaAsset,
  insertMediaAsset,
  listMediaAssets,
  updateMediaAsset,
} from '@/modules/media/repository';
import { getMediaStorage } from '@/modules/media/storage';
import {
  applyImagePipelineToAsset,
  isProcessableImage,
} from '@/modules/media';
import {
  detectPastoralFile,
  extensionForContentType,
  isPastoralContentTypeAllowed,
  PASTORAL_MAX_BYTES,
} from './file-detect';
import { assertCanManagePastoralMedia, assertCanReadPastoralContent } from './policies';
import { createPastoralContent } from './service';
import type { CreatePastoralContentBody } from './schemas';
import { PASTORAL_CONTENT_TYPES } from './constants';

const PASTORAL_KINDS = [
  'pastoral_attachment',
  'pastoral_cover',
  'pastoral_audio',
  'pastoral_video',
] as const;

function toLibraryItem(row: {
  id: string;
  contentType: string | null;
  byteSize: number | null;
  kind: string;
  originalFileName: string | null;
  contentSha256: string | null;
  widthPx: number | null;
  heightPx: number | null;
  durationSeconds: number | null;
  processingStatus: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    contentType: row.contentType,
    byteSize: row.byteSize,
    kind: row.kind,
    originalFileName: row.originalFileName,
    contentSha256: row.contentSha256,
    widthPx: row.widthPx,
    heightPx: row.heightPx,
    durationSeconds: row.durationSeconds,
    processingStatus: row.processingStatus,
    metadata: row.metadata ?? {},
    url: `/api/v1/media/${row.id}/content`,
    createdAt: row.createdAt.toISOString(),
    duplicateOfId: null as string | null,
  };
}

export async function listPastoralMediaLibrary(
  ctx: Ctx,
  opts: { q?: string; limit?: number } = {},
) {
  assertCanReadPastoralContent(ctx);
  const rows = await listMediaAssets(getDb(), ctx, {
    kinds: [...PASTORAL_KINDS],
    q: opts.q,
    limit: opts.limit ?? 50,
  });
  return { data: rows.map(toLibraryItem) };
}

/**
 * Upload one pastoral file into the media library.
 * Detects type, suggests content metadata, dedupes by SHA-256.
 */
export async function uploadPastoralMediaFile(
  ctx: Ctx,
  input: {
    bytes: Buffer;
    fileName: string;
    declaredContentType?: string;
    /** From client video probe; stored on media_assets when valid. */
    durationSeconds?: number;
  },
) {
  assertCanManagePastoralMedia(ctx);
  const detected = detectPastoralFile({
    fileName: input.fileName,
    bytes: input.bytes,
    declaredContentType: input.declaredContentType,
  });

  if (
    !isPastoralContentTypeAllowed(detected.contentType, detected.mediaClass)
  ) {
    throw validationFailed([
      {
        field: 'file',
        code: 'unsupported_type',
        message:
          'Supported: JPG/PNG/WEBP/GIF, PDF/DOCX/TXT/PPTX, MP3/M4A/WAV, MP4/MOV',
      },
    ]);
  }

  const maxBytes = PASTORAL_MAX_BYTES[detected.mediaClass];
  if (input.bytes.byteLength === 0 || input.bytes.byteLength > maxBytes) {
    throw validationFailed([
      {
        field: 'file',
        code: 'invalid_size',
        message: `File must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))}MB for ${detected.mediaClass}`,
      },
    ]);
  }

  const db = getDb();
  const existing = await findMediaBySha256(db, ctx, detected.sha256, [
    ...PASTORAL_KINDS,
  ]);
  if (existing) {
    return {
      ...toLibraryItem(existing),
      duplicateOfId: existing.id,
      suggestion: {
        title: detected.suggestedTitle,
        contentType: detected.suggestedContentType,
        mediaRole: detected.suggestedMediaRole,
      },
      status: 'ready' as const,
      reused: true,
    };
  }

  const id = newId();
  const ext = extensionForContentType(detected.contentType);
  const storageKey = `${ctx.churchId}/${detected.suggestedKind}/${id}.${ext}`;
  await getMediaStorage().put(storageKey, input.bytes, {
    contentType: detected.contentType,
  });

  const baseMetadata: Record<string, unknown> = {
    mediaClass: detected.mediaClass,
    extension: detected.extension,
    suggestedContentType: detected.suggestedContentType,
    suggestedTitle: detected.suggestedTitle,
  };

  const durationSeconds =
    detected.mediaClass === 'video' &&
    input.durationSeconds != null &&
    Number.isInteger(input.durationSeconds) &&
    input.durationSeconds > 0 &&
    input.durationSeconds <= 14_400
      ? input.durationSeconds
      : null;

  await insertMediaAsset(db, ctx, {
    id,
    storageKey,
    contentType: detected.contentType,
    byteSize: input.bytes.byteLength,
    kind: detected.suggestedKind,
    originalFileName: input.fileName.slice(0, 500),
    contentSha256: detected.sha256,
    widthPx: detected.widthPx,
    heightPx: detected.heightPx,
    durationSeconds,
    processingStatus: isProcessableImage(detected.contentType)
      ? 'processing'
      : 'ready',
    metadata: baseMetadata,
  });

  if (isProcessableImage(detected.contentType)) {
    const pipeline = await applyImagePipelineToAsset(db, ctx, {
      assetId: id,
      storageKey,
      bytes: input.bytes,
      contentType: detected.contentType,
      existingMetadata: baseMetadata,
    });
    if (!pipeline.ok) {
      // Original bytes already on disk; feed falls back to original URL.
      console.error('pastoral image pipeline failed', {
        assetId: id,
        error: pipeline.error,
      });
    }
  }

  await writeAudit(db, ctx, {
    action: 'pastoral.media.uploaded',
    entityType: 'media_asset',
    entityId: id,
    metadata: {
      kind: detected.suggestedKind,
      contentType: detected.contentType,
      byteSize: input.bytes.byteLength,
      mediaClass: detected.mediaClass,
    },
  });

  const row = await getMediaAsset(db, ctx, id);
  return {
    ...toLibraryItem(row!),
    suggestion: {
      title: detected.suggestedTitle,
      contentType: detected.suggestedContentType,
      mediaRole: detected.suggestedMediaRole,
    },
    status: (row?.processingStatus === 'failed' ? 'failed' : 'ready') as
      | 'ready'
      | 'failed',
    reused: false,
  };
}

export async function createDraftsFromUploads(
  ctx: Ctx,
  items: Array<{
    mediaAssetId: string;
    posterMediaAssetId?: string;
    durationSeconds?: number;
    title?: string;
    contentType?: (typeof PASTORAL_CONTENT_TYPES)[number];
    summary?: string;
    showInHome?: boolean;
    showInSpiritualGrowth?: boolean;
  }>,
) {
  assertCanManagePastoralMedia(ctx);
  const db = getDb();
  const created: Array<{ id: string; title: string; mediaAssetId: string }> = [];

  for (const item of items) {
    const media = await getMediaAsset(db, ctx, item.mediaAssetId);
    if (!media || !PASTORAL_KINDS.includes(media.kind as (typeof PASTORAL_KINDS)[number])) {
      throw validationFailed([
        {
          field: 'mediaAssetId',
          code: 'invalid',
          message: `Media ${item.mediaAssetId} is not a pastoral library asset`,
        },
      ]);
    }
    if (item.posterMediaAssetId) {
      const poster = await getMediaAsset(db, ctx, item.posterMediaAssetId);
      if (!poster) {
        throw validationFailed([
          {
            field: 'posterMediaAssetId',
            code: 'invalid',
            message: `Poster ${item.posterMediaAssetId} was not found`,
          },
        ]);
      }
    }
    const meta = (media.metadata ?? {}) as Record<string, unknown>;
    const suggestedTitle =
      typeof meta.suggestedTitle === 'string'
        ? meta.suggestedTitle
        : media.originalFileName ?? 'Untitled upload';
    const suggestedType =
      typeof meta.suggestedContentType === 'string' &&
      (PASTORAL_CONTENT_TYPES as readonly string[]).includes(
        meta.suggestedContentType,
      )
        ? (meta.suggestedContentType as (typeof PASTORAL_CONTENT_TYPES)[number])
        : 'pastoral_message';

    const role =
      media.kind === 'pastoral_audio'
        ? 'audio'
        : media.kind === 'pastoral_video'
          ? 'video'
          : media.kind === 'pastoral_cover'
            ? 'cover'
            : 'document';

    if (
      role === 'video' &&
      item.durationSeconds != null &&
      media.durationSeconds == null
    ) {
      await updateMediaAsset(db, ctx, media.id, {
        durationSeconds: item.durationSeconds,
      });
    }

    const body: CreatePastoralContentBody = {
      contentType: item.contentType ?? suggestedType,
      title: (item.title?.trim() || suggestedTitle).slice(0, 200),
      summary: item.summary,
      sourceKind: 'upload',
      showInHome: item.showInHome ?? true,
      showInSpiritualGrowth: item.showInSpiritualGrowth ?? true,
      coverMediaId: role === 'cover' ? media.id : undefined,
      durationSeconds:
        role === 'video'
          ? (item.durationSeconds ?? media.durationSeconds ?? undefined)
          : undefined,
      media: [
        {
          mediaAssetId: media.id,
          role,
          sortOrder: 0,
          posterMediaAssetId:
            role === 'video' ? item.posterMediaAssetId : undefined,
          durationSeconds:
            role === 'video' ? item.durationSeconds : undefined,
        },
      ],
    };

    const content = await createPastoralContent(ctx, body);
    created.push({
      id: content.id,
      title: content.title,
      mediaAssetId: media.id,
    });
  }

  return { data: created, count: created.length };
}
