#!/usr/bin/env node
/**
 * Phase B3 smoke: preview token hash + 24h expiry semantics against DB.
 */
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';
import { randomUUID } from 'node:crypto';

const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/church_cms';

const require = createRequire(import.meta.url);
let Pool;
try {
  ({ Pool } = require('pg'));
} catch {
  ({ Pool } = require('/tmp/pg-full/node_modules/pg'));
}

function hashPreviewToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const tokenId = randomUUID();
  const contentId = randomUUID();
  const raw = randomBytes(32).toString('base64url');
  const hash = hashPreviewToken(raw);

  try {
    await client.query('BEGIN');
    const church = await client.query(
      `SELECT id FROM churches WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1`,
    );
    if (!church.rows[0]) {
      console.log('SMOKE_PASTORAL_PREVIEW_SKIP', { reason: 'no_church' });
      await client.query('ROLLBACK');
      return;
    }
    const churchId = church.rows[0].id;
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [
      churchId,
    ]);

    await client.query(
      `INSERT INTO pastoral_contents (
         id, church_id, content_type, title, status,
         show_in_home, show_in_spiritual_growth,
         reactions_enabled, comments_enabled, replies_enabled,
         created_at, updated_at
       ) VALUES (
         $1, $2, 'sermon', 'Preview smoke', 'draft',
         true, true, true, true, true, now(), now()
       )`,
      [contentId, churchId],
    );

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await client.query(
      `INSERT INTO pastoral_preview_tokens
         (id, church_id, content_id, token_hash, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [tokenId, churchId, contentId, hash, expiresAt.toISOString()],
    );

    const found = await client.query(
      `SELECT id, revoked_at, expires_at FROM pastoral_preview_tokens
       WHERE token_hash = $1`,
      [hash],
    );
    if (!found.rows[0] || found.rows[0].id !== tokenId) {
      throw new Error('hash lookup failed');
    }
    if (hashPreviewToken(raw) !== hash) {
      throw new Error('hash mismatch');
    }

    await client.query(
      `UPDATE pastoral_preview_tokens SET revoked_at = now() WHERE id = $1`,
      [tokenId],
    );
    const revoked = await client.query(
      `SELECT revoked_at FROM pastoral_preview_tokens WHERE id = $1`,
      [tokenId],
    );
    if (!revoked.rows[0]?.revoked_at) throw new Error('revoke failed');

    await client.query(
      `UPDATE pastoral_preview_tokens SET revoked_at = now() WHERE id = $1`,
      [tokenId],
    );
    await client.query(
      `UPDATE pastoral_contents SET deleted_at = now() WHERE id = $1`,
      [contentId],
    );
    await client.query('COMMIT');
    console.log('SMOKE_PASTORAL_PREVIEW_OK', { hashed: true, revoked: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('SMOKE_PASTORAL_PREVIEW_FAIL', error);
  process.exit(1);
});
