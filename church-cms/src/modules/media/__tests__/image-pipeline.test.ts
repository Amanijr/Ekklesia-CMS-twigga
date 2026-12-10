import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { resetEnvCache } from '../../../platform/config/env.ts';

describe('processImageBuffer', () => {
  it('strips GPS/EXIF and never upscales; blur under 1KB', async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'ek-img-'));
    const prevCwd = process.cwd();
    const prevStorage = process.env.STORAGE_PROVIDER;
    process.env.STORAGE_PROVIDER = 'local';
    resetEnvCache();
    try {
      process.chdir(tmp);
      await mkdir(path.join(tmp, '.data', 'media'), { recursive: true });

      const withGps = await sharp({
        create: {
          width: 80,
          height: 60,
          channels: 3,
          background: { r: 20, g: 40, b: 60 },
        },
      })
        .jpeg()
        .withMetadata({
          orientation: 6,
          exif: {
            IFD0: { Copyright: 'ekklesia-pipeline-test' },
            IFD3: {
              GPSLatitude: '1/1,2/1,3/1',
              GPSLatitudeRef: 'N',
              GPSLongitude: '4/1,5/1,6/1',
              GPSLongitudeRef: 'E',
            },
          },
        })
        .toBuffer();

      const before = await sharp(withGps).metadata();
      assert.ok(before.exif != null, 'fixture must contain EXIF/GPS');

      const { processImageBuffer } = await import('../image-pipeline.ts');
      const result = await processImageBuffer(withGps, {
        assetId: '11111111-1111-1111-1111-111111111111',
        churchId: '22222222-2222-2222-2222-222222222222',
        contentType: 'image/jpeg',
      });

      assert.equal(result.widthPx, 80);
      assert.equal(result.heightPx, 60);
      assert.ok(result.blurDataUrl.startsWith('data:image/webp;base64,'));
      assert.ok(Buffer.byteLength(result.blurDataUrl, 'utf8') < 1024);

      const outMeta = await sharp(result.sanitizedOriginal).metadata();
      assert.equal(outMeta.exif, undefined);
      assert.notEqual(outMeta.orientation, 6);

      const thumbAbs = path.join(tmp, '.data', 'media', result.variants.thumb);
      const thumbMeta = await sharp(await readFile(thumbAbs)).metadata();
      assert.ok((thumbMeta.width ?? 999) <= 80);

      const cardAbs = path.join(tmp, '.data', 'media', result.variants.card);
      assert.ok((await readFile(cardAbs)).byteLength > 0);
    } finally {
      process.chdir(prevCwd);
      if (prevStorage === undefined) delete process.env.STORAGE_PROVIDER;
      else process.env.STORAGE_PROVIDER = prevStorage;
      resetEnvCache();
      await rm(tmp, { recursive: true, force: true });
    }
  });
});
