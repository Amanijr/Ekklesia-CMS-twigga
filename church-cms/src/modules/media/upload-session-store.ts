import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { absolutePathForKey } from './local-store';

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

export async function writeUploadChunk(
  churchId: string,
  sessionId: string,
  index: number,
  bytes: Buffer,
): Promise<void> {
  const full = chunkPath(churchId, sessionId, index);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function readUploadChunk(
  churchId: string,
  sessionId: string,
  index: number,
): Promise<Buffer> {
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
  const root = absolutePathForKey(path.join(churchId, 'upload-sessions'));
  try {
    const entries = await readdir(root, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
}
