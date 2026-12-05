#!/usr/bin/env node
/**
 * Idempotent: create church_venues from distinct non-empty events.location.
 */
import { createRequire } from 'node:module';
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

const pool = new Pool({ connectionString: databaseUrl });

async function main() {
  const client = await pool.connect();
  let created = 0;
  try {
    const churches = await client.query(
      `SELECT id FROM churches WHERE deleted_at IS NULL`,
    );
    for (const church of churches.rows) {
      await client.query(`SELECT set_config('app.church_id', $1, true)`, [
        church.id,
      ]);
      const locs = await client.query(
        `SELECT DISTINCT trim(location) AS name
         FROM events
         WHERE church_id = $1
           AND location IS NOT NULL
           AND trim(location) <> ''
           AND deleted_at IS NULL`,
        [church.id],
      );
      for (const row of locs.rows) {
        const name = row.name;
        const exists = await client.query(
          `SELECT id FROM church_venues
           WHERE church_id = $1 AND deleted_at IS NULL
             AND lower(name) = lower($2)
           LIMIT 1`,
          [church.id, name],
        );
        if (exists.rows[0]) continue;
        await client.query(
          `INSERT INTO church_venues (id, church_id, name, is_active, created_at, updated_at)
           VALUES ($1, $2, $3, true, now(), now())`,
          [randomUUID(), church.id, name],
        );
        created += 1;
      }
    }
    console.log('SEED_VENUES_OK', { created });
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('SEED_VENUES_FAIL', error);
  process.exit(1);
});
