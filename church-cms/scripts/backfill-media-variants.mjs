#!/usr/bin/env node
/**
 * Backfill image variants + blur placeholders for existing media_assets.
 *
 * Usage:
 *   node scripts/backfill-media-variants.mjs [--dry-run] [--batch=20]
 */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/church_cms';
const dryRun = process.argv.includes('--dry-run');
const batchArg = process.argv.find((a) => a.startsWith('--batch='));
const batchSize = batchArg ? Number(batchArg.split('=')[1]) || 20 : 20;

const require = createRequire(import.meta.url);
let Pool;
try {
  ({ Pool } = require('pg'));
} catch {
  ({ Pool } = require('/tmp/pg-full/node_modules/pg'));
}

const sharp = require('sharp');
const ROOT = path.join(process.cwd(), '.data', 'media');
const VARIANT_WIDTHS = { thumb: 320, card: 720, full: 1440 };

function abs(key) {
  return path.join(ROOT, key.replace(/\.\./g, '').replace(/^\/+/, ''));
}

async function processOne(row) {
  const bytes = await readFile(abs(row.storage_key));
  const base = sharp(bytes, { limitInputPixels: 40_000_000, animated: false }).rotate();
  const meta = await base.metadata();
  const widthPx = meta.width ?? 0;
  const heightPx = meta.height ?? 0;
  if (widthPx < 1 || heightPx < 1) throw new Error('no dimensions');

  const isGif =
    row.content_type === 'image/gif' ||
    bytes.subarray(0, 6).toString('ascii').startsWith('GIF');

  let sanitized = bytes;
  let contentType = row.content_type;
  if (!isGif) {
    sanitized = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .toFormat(meta.format === 'png' ? 'png' : 'jpeg', {
        quality: meta.format === 'png' ? undefined : 92,
      })
      .toBuffer();
    contentType = meta.format === 'png' ? 'image/png' : 'image/jpeg';
  }

  const source = isGif
    ? sharp(bytes, { limitInputPixels: 40_000_000, pages: 1 }).rotate()
    : sharp(sanitized, { limitInputPixels: 40_000_000 });

  const variants = {
    thumb: `${row.church_id}/variants/${row.id}/thumb.webp`,
    card: `${row.church_id}/variants/${row.id}/card.webp`,
    full: `${row.church_id}/variants/${row.id}/full.webp`,
  };

  const { writeFile, mkdir } = await import('node:fs/promises');
  for (const [name, maxWidth] of Object.entries(VARIANT_WIDTHS)) {
    const width = Math.min(maxWidth, widthPx);
    const buf = await source
      .clone()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    const full = abs(variants[name]);
    if (!dryRun) {
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, buf);
    }
  }

  const blurBuf = await source
    .clone()
    .resize({ width: 16, withoutEnlargement: true })
    .webp({ quality: 40 })
    .toBuffer();
  const blurDataUrl = `data:image/webp;base64,${blurBuf.toString('base64')}`;
  const sha256 = createHash('sha256').update(sanitized).digest('hex');

  return {
    sanitized,
    contentType,
    widthPx,
    heightPx,
    variants,
    blurDataUrl,
    sha256,
    byteSize: sanitized.byteLength,
  };
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  let processed = 0;
  let failed = 0;
  try {
    for (;;) {
      const { rows } = await client.query(
        `SELECT id, church_id, storage_key, content_type, metadata
         FROM media_assets
         WHERE deleted_at IS NULL
           AND content_type LIKE 'image/%'
           AND (metadata->>'variants') IS NULL
         ORDER BY created_at ASC
         LIMIT $1`,
        [batchSize],
      );
      if (rows.length === 0) break;

      for (const row of rows) {
        try {
          await client.query(`SELECT set_config('app.church_id', $1, true)`, [
            row.church_id,
          ]);
          const result = await processOne(row);
          if (dryRun) {
            console.log('DRY', row.id, result.widthPx, result.heightPx);
          } else {
            const { writeFile, mkdir } = await import('node:fs/promises');
            const full = abs(row.storage_key);
            await mkdir(path.dirname(full), { recursive: true });
            await writeFile(full, result.sanitized);
            const metadata = {
              ...(row.metadata && typeof row.metadata === 'object'
                ? row.metadata
                : {}),
              variants: result.variants,
              blurDataUrl: result.blurDataUrl,
            };
            await client.query(
              `UPDATE media_assets
               SET content_type = $2,
                   byte_size = $3,
                   width_px = $4,
                   height_px = $5,
                   content_sha256 = $6,
                   processing_status = 'ready',
                   metadata = $7::jsonb,
                   updated_at = now()
               WHERE id = $1`,
              [
                row.id,
                result.contentType,
                result.byteSize,
                result.widthPx,
                result.heightPx,
                result.sha256,
                JSON.stringify(metadata),
              ],
            );
            console.log('OK', row.id);
          }
          processed += 1;
        } catch (error) {
          failed += 1;
          console.error('FAIL', row.id, error.message || error);
          if (!dryRun) {
            await client.query(
              `UPDATE media_assets
               SET processing_status = 'failed',
                   metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('pipelineError', $2),
                   updated_at = now()
               WHERE id = $1`,
              [row.id, String(error.message || error).slice(0, 500)],
            );
          }
        }
      }

      if (rows.length < batchSize) break;
    }
    console.log(
      dryRun
        ? `BACKFILL_DRY_DONE processed=${processed} failed=${failed}`
        : `BACKFILL_OK processed=${processed} failed=${failed}`,
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('BACKFILL_FAIL', error);
  process.exitCode = 1;
});
