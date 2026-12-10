import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resetEnvCache } from '../../../platform/config/env.ts';
import { UPLOAD_CHUNK_BYTES } from '../upload-sessions.ts';
import {
  assembleUploadChunks,
  deleteUploadSessionFiles,
  writeUploadChunk,
} from '../../media/upload-session-store.ts';

describe('upload session chunk math', () => {
  it('uses 5 MiB chunks and computes totals', () => {
    assert.equal(UPLOAD_CHUNK_BYTES, 5_242_880);
    const totalBytes = 12_000_000;
    const chunksTotal = Math.ceil(totalBytes / UPLOAD_CHUNK_BYTES);
    assert.equal(chunksTotal, 3);
    const last = totalBytes - UPLOAD_CHUNK_BYTES * (chunksTotal - 1);
    assert.equal(last, totalBytes - 2 * UPLOAD_CHUNK_BYTES);
  });

  it('merges received indexes idempotently', () => {
    const existing = [0, 2];
    const next = Array.from(new Set([...existing, 2, 1])).sort((a, b) => a - b);
    assert.deepEqual(next, [0, 1, 2]);
  });

  it('treats sessions as expired after 24h', () => {
    const ttl = 24 * 60 * 60 * 1000;
    const created = Date.UTC(2026, 0, 1, 0, 0, 0);
    const expires = created + ttl;
    assert.ok(Date.UTC(2026, 0, 1, 23, 59, 59) < expires);
    assert.ok(Date.UTC(2026, 0, 2, 0, 0, 1) > expires);
  });
});

describe('upload session local store', () => {
  it('writes chunks idempotently and assembles in index order', async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'ek-up-'));
    const prev = process.cwd();
    const prevStorage = process.env.STORAGE_PROVIDER;
    process.env.STORAGE_PROVIDER = 'local';
    resetEnvCache();
    const churchId = '11111111-1111-1111-1111-111111111111';
    const sessionId = '22222222-2222-2222-2222-222222222222';
    try {
      process.chdir(tmp);
      const a = Buffer.from('AAAA');
      const b = Buffer.from('BBBB');
      const c = Buffer.from('CCCC');

      await writeUploadChunk(churchId, sessionId, 0, a);
      await writeUploadChunk(churchId, sessionId, 2, c);
      // Idempotent rewrite of chunk 0
      await writeUploadChunk(churchId, sessionId, 0, a);
      await writeUploadChunk(churchId, sessionId, 1, b);

      const assembled = await assembleUploadChunks(churchId, sessionId, 3);
      assert.equal(assembled.toString('utf8'), 'AAAABBBBCCCC');

      await deleteUploadSessionFiles(churchId, sessionId);
    } finally {
      process.chdir(prev);
      if (prevStorage === undefined) delete process.env.STORAGE_PROVIDER;
      else process.env.STORAGE_PROVIDER = prevStorage;
      resetEnvCache();
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
