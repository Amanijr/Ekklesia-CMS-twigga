import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import type { ReadStream } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(process.cwd(), '.data', 'media');

export function absolutePathForKey(storageKey: string): string {
  const safe = storageKey.replace(/\.\./g, '').replace(/^\/+/, '');
  return path.join(ROOT, safe);
}

export async function writeMediaBytes(
  storageKey: string,
  bytes: Buffer,
): Promise<void> {
  const full = absolutePathForKey(storageKey);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}

export async function readMediaBytes(storageKey: string): Promise<Buffer> {
  return readFile(absolutePathForKey(storageKey));
}

/** File size without reading the whole blob. */
export async function statMedia(
  storageKey: string,
): Promise<{ size: number }> {
  const info = await stat(absolutePathForKey(storageKey));
  return { size: info.size };
}

/**
 * Open a readable stream for a stored blob.
 * `end` is inclusive (matches Node createReadStream / HTTP Range).
 */
export function openMediaReadStream(
  storageKey: string,
  opts?: { start?: number; end?: number },
): ReadStream {
  return createReadStream(absolutePathForKey(storageKey), {
    start: opts?.start,
    end: opts?.end,
  });
}

/** Best-effort delete of a stored blob (missing file is OK). */
export async function deleteMediaBytes(storageKey: string): Promise<void> {
  try {
    await unlink(absolutePathForKey(storageKey));
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? (error as { code?: string }).code
        : undefined;
    if (code !== 'ENOENT') throw error;
  }
}
