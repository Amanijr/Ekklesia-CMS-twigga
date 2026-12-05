#!/usr/bin/env node
/**
 * Phase B1 smoke: image pipeline variants + Range 206 math against a real file.
 */
import { createRequire } from 'node:module';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/church_cms';

const require = createRequire(import.meta.url);
let Pool;
try {
  ({ Pool } = require('pg'));
} catch {
  ({ Pool } = require('/tmp/pg-full/node_modules/pg'));
}
const sharp = require('sharp');

const churchId = '11111111-1111-1111-1111-111111111111';
const actorId = 'cccccccc-0001-0001-0001-000000000001';
const mediaId = crypto.randomUUID();
const ROOT = path.join(process.cwd(), '.data', 'media');

function abs(key) {
  return path.join(ROOT, key.replace(/\.\./g, '').replace(/^\/+/, ''));
}

function parseRangeHeader(header, size) {
  if (!header || size <= 0) return null;
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) return null;
  const spec = trimmed.slice(6).trim();
  if (spec.includes(',')) return null;
  const dash = spec.indexOf('-');
  if (dash < 0) return null;
  const startRaw = spec.slice(0, dash).trim();
  const endRaw = spec.slice(dash + 1).trim();
  if (startRaw === '' && endRaw !== '') {
    const suffix = Number(endRaw);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    if (suffix >= size) return { start: 0, end: size - 1 };
    return { start: size - suffix, end: size - 1 };
  }
  if (startRaw === '') return null;
  const start = Number(startRaw);
  if (!Number.isInteger(start) || start < 0) return null;
  if (endRaw === '') {
    if (start >= size) return 'unsatisfiable';
    return { start, end: size - 1 };
  }
  const end = Number(endRaw);
  if (!Number.isInteger(end) || end < 0 || start > end) return null;
  if (start >= size) return 'unsatisfiable';
  return { start, end: Math.min(end, size - 1) };
}

async function streamRange(filePath, start, end) {
  const nodeStream = createReadStream(filePath, { start, end });
  const web = Readable.toWeb(nodeStream);
  const reader = web.getReader();
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const storageKey = `${churchId}/pastoral_cover/${mediaId}.jpg`;
  const variants = {
    thumb: `${churchId}/variants/${mediaId}/thumb.webp`,
    card: `${churchId}/variants/${mediaId}/card.webp`,
    full: `${churchId}/variants/${mediaId}/full.webp`,
  };

  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [
      churchId,
    ]);

    const withGps = await sharp({
      create: {
        width: 640,
        height: 360,
        channels: 3,
        background: { r: 30, g: 60, b: 90 },
      },
    })
      .jpeg()
      .withMetadata({
        exif: {
          IFD0: { Copyright: 'smoke-b1' },
          IFD3: {
            GPSLatitude: '1/1,2/1,3/1',
            GPSLatitudeRef: 'N',
            GPSLongitude: '4/1,5/1,6/1',
            GPSLongitudeRef: 'E',
          },
        },
      })
      .toBuffer();

    const sanitized = await sharp(withGps, { limitInputPixels: 40_000_000 })
      .rotate()
      .jpeg({ quality: 92 })
      .toBuffer();
    const outMeta = await sharp(sanitized).metadata();
    if (outMeta.exif) throw new Error('GPS/EXIF not stripped');

    await mkdir(path.dirname(abs(storageKey)), { recursive: true });
    await writeFile(abs(storageKey), sanitized);

    for (const [name, width] of [
      ['thumb', 320],
      ['card', 720],
      ['full', 1440],
    ]) {
      const key = variants[name];
      const buf = await sharp(sanitized)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 78 })
        .toBuffer();
      await mkdir(path.dirname(abs(key)), { recursive: true });
      await writeFile(abs(key), buf);
    }

    const blurBuf = await sharp(sanitized)
      .resize({ width: 16, withoutEnlargement: true })
      .webp({ quality: 40 })
      .toBuffer();
    const blurDataUrl = `data:image/webp;base64,${blurBuf.toString('base64')}`;
    const sha = createHash('sha256').update(sanitized).digest('hex');

    await client.query(
      `INSERT INTO media_assets (
         id, church_id, storage_key, content_type, byte_size, kind,
         content_sha256, width_px, height_px, processing_status, metadata,
         created_by, updated_by
       ) VALUES ($1,$2,$3,'image/jpeg',$4,'pastoral_cover',$5,640,360,'ready',$6::jsonb,$7,$7)`,
      [
        mediaId,
        churchId,
        storageKey,
        sanitized.byteLength,
        sha,
        JSON.stringify({ variants, blurDataUrl }),
        actorId,
      ],
    );

    const check = await client.query(
      `SELECT metadata->'variants'->>'card' AS card,
              metadata ? 'blurDataUrl' AS has_blur
       FROM media_assets WHERE id = $1`,
      [mediaId],
    );
    if (!check.rows[0]?.card || !check.rows[0]?.has_blur) {
      throw new Error('variants/blur missing in DB');
    }

    // Range request against stored original → 206 semantics.
    const total = sanitized.byteLength;
    const parsed = parseRangeHeader('bytes=0-99', total);
    if (!parsed || parsed === 'unsatisfiable') throw new Error('range parse failed');
    const slice = await streamRange(abs(storageKey), parsed.start, parsed.end);
    if (slice.byteLength !== 100) {
      throw new Error(`expected 100 bytes got ${slice.byteLength}`);
    }
    const unsat = parseRangeHeader(`bytes=${total}-`, total);
    if (unsat !== 'unsatisfiable') throw new Error('expected 416 unsatisfiable');

    // Variant file exists and is WebP.
    const cardBytes = await readFile(abs(variants.card));
    const cardMeta = await sharp(cardBytes).metadata();
    if (cardMeta.format !== 'webp') throw new Error('card variant not webp');
    if ((cardMeta.width ?? 9999) > 640) throw new Error('variant upscaled');

    await client.query('ROLLBACK');
    // Clean temp blobs for this smoke id (best-effort).
    await rm(path.dirname(abs(variants.thumb)), { recursive: true, force: true }).catch(
      () => undefined,
    );
    await rm(abs(storageKey), { force: true }).catch(() => undefined);

    console.log('SMOKE_PASTORAL_MEDIA_OK', {
      mediaId,
      card: check.rows[0].card,
      rangeStatus: 206,
      unsatisfiable: 416,
      cardWidth: cardMeta.width,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('SMOKE_PASTORAL_MEDIA_FAIL', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
