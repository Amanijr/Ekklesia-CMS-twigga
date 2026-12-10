import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getEnv } from '@/platform/config/env';
import { absolutePathForKey } from './local-store';
import { getMediaStorage } from './storage';

function sessionDir(churchId: string, sessionId: string): string {
  return absolutePathForKey(
    path.join(churchId, 'upload-sessions', sessionId),
  );
}

function chunkPath(
  churchId: string,
  sessionId: string,
  index: number,
): string {
  return path.join(sessionDir(churchId, sessionId), `${index}.part`);
}

function chunkKey(churchId: string, sessionId: string, index: number): string {
  return `${churchId}/upload-sessions/${sessionId}/${index}.part`;
}

function manifestKey(churchId: string, sessionId: string): string {
  return `${churchId}/upload-sessions/${sessionId}/manifest.json`;
}

function objectChunksEnabled(): boolean {
  return getEnv().STORAGE_PROVIDER === 'twigga';
}

async function readManifest(
  churchId: string,
  sessionId: string,
): Promise<number[]> {
  try {
    const raw = await getMediaStorage().get(manifestKey(churchId, sessionId));
    const parsed = JSON.parse(raw.toString('utf8')) as { indexes?: unknown };
    if (!Array.isArray(parsed.indexes)) return [];
    return parsed.indexes.filter((n): n is number => Number.isInteger(n));
  } catch {
    return [];
  }
}

async function writeManifest(
  churchId: string,
  sessionId: string,
  indexes: number[],
): Promise<void> {
  await getMediaStorage().put(
    manifestKey(churchId, sessionId),
    Buffer.from(JSON.stringify({ indexes }), 'utf8'),
    { contentType: 'application/json' },
  );
}

export async function writeUploadChunk(
  churchId: string,
  sessionId: string,
  index: number,
  bytes: Buffer,
): Promise<void> {
  if (objectChunksEnabled()) {
    await getMediaStorage().put(chunkKey(churchId, sessionId, index), bytes, {
      contentType: 'application/octet-stream',
    });
    const indexes = Array.from(
      new Set([...(await readManifest(churchId, sessionId)), index]),
    ).sort((a, b) => a - b);
    await writeManifest(churchId, sessionId, indexes);
    return;
  }
  const full = chunkPath(churchId, sessionId, index);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function readUploadChunk(
  churchId: string,
  sessionId: string,
  index: number,
): Promise<Buffer> {
  if (objectChunksEnabled()) {
    return getMediaStorage().get(chunkKey(churchId, sessionId, index));
  }
  return readFile(chunkPath(churchId, sessionId, index));
}

export async function assembleUploadChunks(
  churchId: string,
  sessionId: string,
  chunksTotal: number,
): Promise<Buffer> {
  const parts: Buffer[] = [];
  for (let i = 0; i < chunksTotal; i += 1) {
    parts.push(await readUploadChunk(churchId, sessionId, i));
  }
  return Buffer.concat(parts);
}

export async function deleteUploadSessionFiles(
  churchId: string,
  sessionId: string,
): Promise<void> {
  if (objectChunksEnabled()) {
    const storage = getMediaStorage();
    const indexes = await readManifest(churchId, sessionId);
    for (const index of indexes) {
      try {
        await storage.delete(chunkKey(churchId, sessionId, index));
      } catch {
        /* best-effort */
      }
    }
    try {
      await storage.delete(manifestKey(churchId, sessionId));
    } catch {
      /* best-effort */
    }
    return;
  }
  try {
    await rm(sessionDir(churchId, sessionId), { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
}

/** Best-effort sweep of orphaned temp dirs for expired sessions. */
export async function listLocalUploadSessionIds(
  churchId: string,
): Promise<string[]> {
  if (objectChunksEnabled()) return [];
  const root = absolutePathForKey(path.join(churchId, 'upload-sessions'));
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}
