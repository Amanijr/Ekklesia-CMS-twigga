#!/usr/bin/env node
/**
 * Phase B2 smoke: composer tables + sw translation + venue seed path + reach aggregate shape.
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

function resolvePastoralLocalizedFields(primary, translation, locale) {
  if (
    locale === 'sw' &&
    translation &&
    translation.language === 'sw' &&
    translation.title?.trim()
  ) {
    return {
      title: translation.title,
      summary: translation.summary ?? primary.summary,
      resolvedLanguage: 'sw',
    };
  }
  return {
    title: primary.title,
    summary: primary.summary,
    resolvedLanguage: primary.primaryLanguage || 'en',
  };
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  const contentId = randomUUID();
  const translationId = randomUUID();
  const venueId = randomUUID();

  try {
    await client.query('BEGIN');
    const church = await client.query(
      `SELECT id, name FROM churches WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1`,
    );
    if (!church.rows[0]) {
      console.log('SMOKE_PASTORAL_COMPOSER_SKIP', { reason: 'no_church' });
      await client.query('ROLLBACK');
      return;
    }
    const churchId = church.rows[0].id;
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [
      churchId,
    ]);

    // Venue create (idempotent-ish unique name)
    const venueName = `Smoke Venue ${contentId.slice(0, 8)}`;
    await client.query(
      `INSERT INTO church_venues (id, church_id, name, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, true, now(), now())`,
      [venueId, churchId, venueName],
    );

    const unit = await client.query(
      `SELECT id, name FROM organisational_units
       WHERE church_id = $1 AND deleted_at IS NULL
       ORDER BY created_at LIMIT 1`,
      [churchId],
    );
    const authoringUnitId = unit.rows[0]?.id ?? null;

    await client.query(
      `INSERT INTO pastoral_contents (
         id, church_id, content_type, title, summary, body, status,
         authoring_unit_id, venue_id, share_enabled, primary_language,
         show_in_home, show_in_spiritual_growth, reactions_enabled,
         comments_enabled, replies_enabled, published_at, created_at, updated_at
       ) VALUES (
         $1, $2, 'sermon', 'Composer smoke EN', 'EN summary', 'EN body', 'published',
         $3, $4, true, 'en',
         true, true, true, true, true, now(), now(), now()
       )`,
      [contentId, churchId, authoringUnitId, venueId],
    );

    await client.query(
      `INSERT INTO pastoral_content_translations (
         id, church_id, content_id, language, title, summary, body,
         prayer_points, reflection_questions, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'sw', 'Moshi wa Kiswahili', 'Muhtasari', 'Mwili',
         '[]'::jsonb, '[]'::jsonb, now(), now()
       )`,
      [translationId, churchId, contentId],
    );

    const swRow = await client.query(
      `SELECT language, title, summary, body FROM pastoral_content_translations
       WHERE content_id = $1 AND deleted_at IS NULL`,
      [contentId],
    );
    const localized = resolvePastoralLocalizedFields(
      {
        title: 'Composer smoke EN',
        summary: 'EN summary',
        primaryLanguage: 'en',
      },
      swRow.rows[0],
      'sw',
    );
    if (localized.title !== 'Moshi wa Kiswahili') {
      throw new Error(`translation resolve failed: ${localized.title}`);
    }

    const reach = await client.query(
      `SELECT count(DISTINCT person_id)::int AS total
       FROM memberships
       WHERE church_id = $1 AND status = 'active' AND deleted_at IS NULL`,
      [churchId],
    );
    const estimatedMembers = reach.rows[0].total;
    if (typeof estimatedMembers !== 'number') {
      throw new Error('reach aggregate missing');
    }

    // Soft-delete smoke rows so re-runs stay clean
    await client.query(
      `UPDATE pastoral_content_translations SET deleted_at = now() WHERE id = $1`,
      [translationId],
    );
    await client.query(
      `UPDATE pastoral_contents SET deleted_at = now() WHERE id = $1`,
      [contentId],
    );
    await client.query(
      `UPDATE church_venues SET deleted_at = now() WHERE id = $1`,
      [venueId],
    );

    await client.query('COMMIT');
    console.log('SMOKE_PASTORAL_COMPOSER_OK', {
      estimatedMembers,
      authoringUnitId: Boolean(authoringUnitId),
      resolvedLanguage: localized.resolvedLanguage,
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('SMOKE_PASTORAL_COMPOSER_FAIL', error);
  process.exit(1);
});
