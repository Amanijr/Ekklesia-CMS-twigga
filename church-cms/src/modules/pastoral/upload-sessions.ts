import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import {
  assembleUploadChunks,
  deleteUploadSessionFiles,
  listLocalUploadSessionIds,
  writeUploadChunk,
} from '@/modules/media/upload-session-store';
import * as sessionsRepo from '@/modules/media/upload-sessions-repository';
import { assertCanManagePastoralMedia } from './policies';
import { uploadPastoralMediaFile } from './media-library';
import { PASTORAL_MAX_BYTES } from './file-detect';

export const UPLOAD_CHUNK_BYTES = 5_242_880;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function maxAllowedBytes(): number {
  return Math.max(
    PASTORAL_MAX_BYTES.image,
    PASTORAL_MAX_BYTES.document,
    PASTORAL_MAX_BYTES.audio,
    PASTORAL_MAX_BYTES.video,
  );
}

async function sweepExpired(ctx: Ctx): Promise<void> {
  const db = getDb();
  const expiredIds = await sessionsRepo.expireOpenSessions(db, ctx);
  const localIds = await listLocalUploadSessionIds(ctx.churchId);
  const stale = await sessionsRepo.listExpiredSessionIds(db, ctx, localIds);
  for (const id of new Set([...expiredIds, ...stale])) {
    await deleteUploadSessionFiles(ctx.churchId, id);
  }
}

export async function createPastoralUploadSession(
  ctx: Ctx,
  input: { fileName: string; contentType: string; totalBytes: number },
) {
  assertCanManagePastoralMedia(ctx);
  await sweepExpired(ctx);

  const fileName = input.fileName.trim().slice(0, 500);
  if (!fileName) {
    throw validationFailed([
      { field: 'fileName', code: 'required', message: 'fileName is required' },
    ]);
  }
  if (
    !Number.isInteger(input.totalBytes) ||
    input.totalBytes < 1 ||
    input.totalBytes > maxAllowedBytes()
  ) {
    throw validationFailed([
      {
        field: 'totalBytes',
        code: 'invalid_size',
        message: `totalBytes must be between 1 and ${maxAllowedBytes()}`,
      },
    ]);
  }

  const chunksTotal = Math.ceil(input.totalBytes / UPLOAD_CHUNK_BYTES);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const sessionId = await sessionsRepo.insertUploadSession(getDb(), ctx, {
    fileName,
    declaredContentType: input.contentType.trim() || 'application/octet-stream',
    totalBytes: input.totalBytes,
    chunkBytes: UPLOAD_CHUNK_BYTES,
    chunksTotal,
    expiresAt,
  });

  return {
    sessionId,
    chunkBytes: UPLOAD_CHUNK_BYTES,
    chunksTotal,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function getPastoralUploadSession(ctx: Ctx, sessionId: string) {
  assertCanManagePastoralMedia(ctx);
  const row = await sessionsRepo.getUploadSession(getDb(), ctx, sessionId);
  if (!row) throw notFound();
  return {
    sessionId: row.id,
    fileName: row.fileName,
    contentType: row.declaredContentType,
    totalBytes: row.totalBytes,
    chunkBytes: row.chunkBytes,
    chunksTotal: row.chunksTotal,
    chunksReceived: row.chunksReceived ?? [],
    status: row.status,
    mediaAssetId: row.mediaAssetId,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function putPastoralUploadChunk(
  ctx: Ctx,
  sessionId: string,
  index: number,
  bytes: Buffer,
) {
  assertCanManagePastoralMedia(ctx);
  const db = getDb();
  const row = await sessionsRepo.getUploadSession(db, ctx, sessionId);
  if (!row) throw notFound();
  if (row.status !== 'open') {
    throw conflict(`Upload session is ${row.status}`);
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    await sessionsRepo.expireOpenSessions(db, ctx);
    await deleteUploadSessionFiles(ctx.churchId, sessionId);
    throw conflict('Upload session expired');
  }
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= row.chunksTotal
  ) {
    throw validationFailed([
      {
        field: 'index',
        code: 'out_of_range',
        message: `Chunk index must be 0..${row.chunksTotal - 1}`,
      },
    ]);
  }

  const isLast = index === row.chunksTotal - 1;
  const expected = isLast
    ? row.totalBytes - row.chunkBytes * (row.chunksTotal - 1)
    : row.chunkBytes;
  if (bytes.byteLength !== expected) {
    throw validationFailed([
      {
        field: 'body',
        code: 'invalid_chunk_size',
        message: `Expected ${expected} bytes for chunk ${index}`,
      },
    ]);
  }

  await writeUploadChunk(ctx.churchId, sessionId, index, bytes);
  const received = await sessionsRepo.markChunkReceived(
    db,
    ctx,
    sessionId,
    index,
    row.chunksReceived ?? [],
  );

  return {
    sessionId,
    index,
    chunksReceived: received,
    chunksTotal: row.chunksTotal,
  };
}

export async function completePastoralUploadSession(
  ctx: Ctx,
  sessionId: string,
  opts: { durationSeconds?: number } = {},
) {
  assertCanManagePastoralMedia(ctx);
  const db = getDb();
  const row = await sessionsRepo.getUploadSession(db, ctx, sessionId);
  if (!row) throw notFound();
  if (row.status === 'completed' && row.mediaAssetId) {
    // Idempotent complete — return existing library item via re-upload path not needed;
    // callers can GET session. Re-run assemble only if still open.
    const { getMediaAsset } = await import('@/modules/media/repository');
    const asset = await getMediaAsset(db, ctx, row.mediaAssetId);
    if (asset) {
      return {
        id: asset.id,
        contentType: asset.contentType,
        byteSize: asset.byteSize,
        kind: asset.kind,
        originalFileName: asset.originalFileName,
        contentSha256: asset.contentSha256,
        widthPx: asset.widthPx,
        heightPx: asset.heightPx,
        durationSeconds: asset.durationSeconds,
        processingStatus: asset.processingStatus,
        metadata: asset.metadata ?? {},
        url: `/api/v1/media/${asset.id}/content`,
        createdAt: asset.createdAt.toISOString(),
        duplicateOfId: null as string | null,
        suggestion: {
          title:
            typeof (asset.metadata as Record<string, unknown>)?.suggestedTitle ===
            'string'
              ? ((asset.metadata as Record<string, unknown>).suggestedTitle as string)
              : asset.originalFileName ?? 'Untitled upload',
          contentType:
            typeof (asset.metadata as Record<string, unknown>)
              ?.suggestedContentType === 'string'
              ? ((asset.metadata as Record<string, unknown>)
                  .suggestedContentType as string)
              : 'pastoral_message',
          mediaRole: 'attachment' as const,
        },
        status: 'ready' as const,
        reused: true,
      };
    }
  }
  if (row.status !== 'open') {
    throw conflict(`Upload session is ${row.status}`);
  }
  if (row.expiresAt.getTime() <= Date.now()) {
    await sessionsRepo.expireOpenSessions(db, ctx);
    throw conflict('Upload session expired');
  }

  const received = new Set(row.chunksReceived ?? []);
  for (let i = 0; i < row.chunksTotal; i += 1) {
    if (!received.has(i)) {
      throw validationFailed([
        {
          field: 'chunks',
          code: 'incomplete',
          message: `Missing chunk ${i}`,
        },
      ]);
    }
  }

  let bytes: Buffer;
  try {
    bytes = await assembleUploadChunks(
      ctx.churchId,
      sessionId,
      row.chunksTotal,
    );
  } catch (error) {
    await sessionsRepo.failUploadSession(db, ctx, sessionId);
    throw error;
  }

  if (bytes.byteLength !== row.totalBytes) {
    await sessionsRepo.failUploadSession(db, ctx, sessionId);
    throw validationFailed([
      {
        field: 'body',
        code: 'size_mismatch',
        message: 'Assembled size does not match declared totalBytes',
      },
    ]);
  }

  try {
    const uploaded = await uploadPastoralMediaFile(ctx, {
      bytes,
      fileName: row.fileName,
      declaredContentType: row.declaredContentType,
      durationSeconds: opts.durationSeconds,
    });

    await sessionsRepo.completeUploadSession(db, ctx, sessionId, uploaded.id);
    await deleteUploadSessionFiles(ctx.churchId, sessionId);
    return uploaded;
  } catch (error) {
    await sessionsRepo.failUploadSession(db, ctx, sessionId);
    throw error;
  }
}
