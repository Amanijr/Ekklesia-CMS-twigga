import { createHash } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { processImageBuffer } from './image-pipeline';
import { getMediaStorage } from './storage';
import * as repo from './repository';

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export function isProcessableImage(contentType: string | null | undefined): boolean {
  return IMAGE_TYPES.has((contentType ?? '').toLowerCase());
}

/**
 * Run the image pipeline for an existing asset: sanitize original, write
 * variants, update metadata. On failure keeps the original and marks failed.
 */
export async function applyImagePipelineToAsset(
  db: Db,
  ctx: Ctx,
  input: {
    assetId: string;
    storageKey: string;
    bytes: Buffer;
    contentType: string;
    existingMetadata?: Record<string, unknown>;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const result = await processImageBuffer(input.bytes, {
      assetId: input.assetId,
      churchId: ctx.churchId,
      contentType: input.contentType,
    });

    await getMediaStorage().put(input.storageKey, result.sanitizedOriginal, {
      contentType: result.sanitizedContentType,
    });
    const sha256 = createHash('sha256')
      .update(result.sanitizedOriginal)
      .digest('hex');

    const metadata: Record<string, unknown> = {
      ...(input.existingMetadata ?? {}),
      variants: result.variants,
      blurDataUrl: result.blurDataUrl,
    };

    await repo.updateMediaAsset(db, ctx, input.assetId, {
      contentType: result.sanitizedContentType,
      byteSize: result.sanitizedOriginal.byteLength,
      widthPx: result.widthPx,
      heightPx: result.heightPx,
      contentSha256: sha256,
      processingStatus: 'ready',
      metadata,
    });
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'image_pipeline_failed';
    const metadata: Record<string, unknown> = {
      ...(input.existingMetadata ?? {}),
      pipelineError: message.slice(0, 500),
    };
    await repo.updateMediaAsset(db, ctx, input.assetId, {
      processingStatus: 'failed',
      metadata,
    });
    return { ok: false, error: message };
  }
}
