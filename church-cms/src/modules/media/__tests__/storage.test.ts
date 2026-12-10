import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { Readable } from 'node:stream';

import { resetEnvCache } from '../../../platform/config/env.ts';
import {
  getMediaStorage,
  setMediaStorageForTests,
  type MediaStorage,
} from '../storage.ts';

describe('getMediaStorage', () => {
  afterEach(() => {
    setMediaStorageForTests(null);
    resetEnvCache();
    delete process.env.STORAGE_PROVIDER;
  });

  it('defaults to local provider put/get/delete', async () => {
    process.env.STORAGE_PROVIDER = 'local';
    resetEnvCache();
    const storage = getMediaStorage();
    const key = `test-church/storage-unit/${Date.now()}.txt`;
    const bytes = Buffer.from('ekklesia-twigga-local');
    await storage.put(key, bytes, { contentType: 'text/plain' });
    const read = await storage.get(key);
    assert.equal(read.equals(bytes), true);
    const { size } = await storage.stat(key);
    assert.equal(size, bytes.byteLength);
    await storage.delete(key);
  });

  it('honours test override', async () => {
    const calls: string[] = [];
    const fake: MediaStorage = {
      async put(key) {
        calls.push(`put:${key}`);
      },
      async get(key) {
        calls.push(`get:${key}`);
        return Buffer.from('x');
      },
      async stat(key) {
        calls.push(`stat:${key}`);
        return { size: 1 };
      },
      async openReadStream(key) {
        calls.push(`stream:${key}`);
        return Readable.from(Buffer.from('x'));
      },
      async delete(key) {
        calls.push(`delete:${key}`);
      },
    };
    setMediaStorageForTests(fake);
    const storage = getMediaStorage();
    await storage.put('a', Buffer.from('1'));
    await storage.get('a');
    assert.deepEqual(calls, ['put:a', 'get:a']);
  });
});
