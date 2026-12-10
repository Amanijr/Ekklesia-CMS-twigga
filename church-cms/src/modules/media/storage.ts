import { Readable } from 'node:stream';
import type { ReadStream } from 'node:fs';
import { getEnv } from '@/platform/config/env';
import {
  twiggaDeleteObject,
  twiggaGetObject,
  twiggaPutObject,
} from '@/platform/twigga';
import {
  absolutePathForKey,
  deleteMediaBytes as localDelete,
  openMediaReadStream as localOpenStream,
  readMediaBytes as localRead,
  statMedia as localStat,
  writeMediaBytes as localWrite,
} from './local-store';

export type MediaPutOptions = {
  contentType?: string;
};

/**
 * Durable media blob port. Local FS today; Twigga Object Storage when
 * STORAGE_PROVIDER=twigga.
 */
export interface MediaStorage {
  put(
    storageKey: string,
    bytes: Buffer,
    opts?: MediaPutOptions,
  ): Promise<void>;
  get(storageKey: string): Promise<Buffer>;
  stat(storageKey: string): Promise<{ size: number }>;
  openReadStream(
    storageKey: string,
    opts?: { start?: number; end?: number },
  ): Promise<Readable>;
  delete(storageKey: string): Promise<void>;
}

class LocalMediaStorage implements MediaStorage {
  async put(storageKey: string, bytes: Buffer): Promise<void> {
    await localWrite(storageKey, bytes);
  }

  async get(storageKey: string): Promise<Buffer> {
    return localRead(storageKey);
  }

  async stat(storageKey: string): Promise<{ size: number }> {
    return localStat(storageKey);
  }

  async openReadStream(
    storageKey: string,
    opts?: { start?: number; end?: number },
  ): Promise<Readable> {
    return localOpenStream(storageKey, opts) as ReadStream;
  }

  async delete(storageKey: string): Promise<void> {
    await localDelete(storageKey);
  }
}

class TwiggaMediaStorage implements MediaStorage {
  async put(
    storageKey: string,
    bytes: Buffer,
    opts?: MediaPutOptions,
  ): Promise<void> {
    const contentType = opts?.contentType ?? 'application/octet-stream';
    await twiggaPutObject(normalizeKey(storageKey), bytes, contentType);
  }

  async get(storageKey: string): Promise<Buffer> {
    return twiggaGetObject(normalizeKey(storageKey));
  }

  async stat(storageKey: string): Promise<{ size: number }> {
    const bytes = await this.get(storageKey);
    return { size: bytes.byteLength };
  }

  async openReadStream(
    storageKey: string,
    opts?: { start?: number; end?: number },
  ): Promise<Readable> {
    const bytes = await this.get(storageKey);
    const start = opts?.start ?? 0;
    const end = opts?.end != null ? opts.end + 1 : bytes.byteLength;
    return Readable.from(bytes.subarray(start, end));
  }

  async delete(storageKey: string): Promise<void> {
    try {
      await twiggaDeleteObject(normalizeKey(storageKey));
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? (error as { code?: string }).code
          : undefined;
      if (code !== 'ENOENT') throw error;
    }
  }
}

function normalizeKey(storageKey: string): string {
  return storageKey.replace(/\.\./g, '').replace(/^\/+/, '');
}

let override: MediaStorage | null = null;

/** Resolve media storage from STORAGE_PROVIDER (or test override). */
export function getMediaStorage(): MediaStorage {
  if (override) return override;
  const provider = getEnv().STORAGE_PROVIDER;
  if (provider === 'twigga') return new TwiggaMediaStorage();
  return new LocalMediaStorage();
}

/** Test helper. */
export function setMediaStorageForTests(storage: MediaStorage | null): void {
  override = storage;
}

/** Local absolute path — only valid for STORAGE_PROVIDER=local. */
export { absolutePathForKey };
