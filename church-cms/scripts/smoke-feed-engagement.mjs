#!/usr/bin/env node
/**
 * Phase D smoke: audience/reaction contracts + DB react → reload persists.
 *
 * Requires local Postgres with seed church/person/pastoral content when available.
 * Falls back to contract-only checks if no suitable rows exist.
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

function nextReactionState(current, action) {
  if (action.type === 'tap') return current == null ? 'amen' : null;
  return action.code === current ? null : action.code;
}

function isAudienceVisibleToMember(audiences, unitIdSet) {
  if (audiences.length === 0) return true;
  return audiences.some(
    (a) =>
      a.audienceType === 'all_members' ||
      (a.audienceType === 'organisational_unit' &&
        a.organisationalUnitId != null &&
        unitIdSet.has(a.organisationalUnitId)),
  );
}

function isReactionSummary(value) {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.reactionTotal !== 'number') return false;
  if (!(value.myReaction === null || typeof value.myReaction === 'string')) {
    return false;
  }
  if ('comments' in value || 'reactions' in value) return false;
  return true;
}

async function persistReactionRoundTrip(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const church = await client.query(
      `SELECT id FROM churches WHERE deleted_at IS NULL ORDER BY created_at LIMIT 1`,
    );
    if (!church.rows[0]) {
      await client.query('ROLLBACK');
      return { skipped: true, reason: 'no_church' };
    }
    const churchId = church.rows[0].id;
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [
      churchId,
    ]);

    const content = await client.query(
      `SELECT id FROM pastoral_contents
       WHERE church_id = $1 AND status = 'published' AND deleted_at IS NULL
       ORDER BY published_at DESC NULLS LAST
       LIMIT 1`,
      [churchId],
    );
    const person = await client.query(
      `SELECT p.id
       FROM people p
       JOIN memberships m ON m.person_id = p.id AND m.church_id = $1
       WHERE p.deleted_at IS NULL
         AND m.deleted_at IS NULL
         AND m.status = 'active'
       ORDER BY p.created_at
       LIMIT 1`,
      [churchId],
    );
    if (!content.rows[0] || !person.rows[0]) {
      await client.query('ROLLBACK');
      return { skipped: true, reason: 'no_content_or_person' };
    }

    const contentId = content.rows[0].id;
    const personId = person.rows[0].id;
    const reactionId = randomUUID();

    await client.query(
      `INSERT INTO pastoral_content_reactions
         (id, church_id, content_id, person_id, reaction_code, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'amen', now(), now())
       ON CONFLICT (church_id, content_id, person_id)
       DO UPDATE SET reaction_code = 'amen', deleted_at = NULL, updated_at = now()`,
      [reactionId, churchId, contentId, personId],
    );

    const mine = await client.query(
      `SELECT reaction_code FROM pastoral_content_reactions
       WHERE church_id = $1 AND content_id = $2 AND person_id = $3
         AND deleted_at IS NULL`,
      [churchId, contentId, personId],
    );
    const total = await client.query(
      `SELECT count(*)::int AS total FROM pastoral_content_reactions
       WHERE church_id = $1 AND content_id = $2 AND deleted_at IS NULL`,
      [churchId, contentId],
    );

    const summary = {
      reactionTotal: total.rows[0].total,
      myReaction: mine.rows[0]?.reaction_code ?? null,
    };
    if (!isReactionSummary(summary) || summary.myReaction !== 'amen') {
      throw new Error(`persist summary mismatch: ${JSON.stringify(summary)}`);
    }

    await client.query(
      `UPDATE pastoral_content_reactions
       SET deleted_at = now(), updated_at = now()
       WHERE church_id = $1 AND content_id = $2 AND person_id = $3`,
      [churchId, contentId, personId],
    );

    const after = await client.query(
      `SELECT reaction_code FROM pastoral_content_reactions
       WHERE church_id = $1 AND content_id = $2 AND person_id = $3
         AND deleted_at IS NULL`,
      [churchId, contentId, personId],
    );
    if (after.rows.length !== 0) {
      throw new Error('reaction soft-delete did not clear active row');
    }

    await client.query('COMMIT');
    return {
      skipped: false,
      contentId,
      reactionTotal: summary.reactionTotal,
      myReaction: summary.myReaction,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  if (nextReactionState(null, { type: 'tap' }) !== 'amen') {
    throw new Error('tap transition failed');
  }
  if (
    !isAudienceVisibleToMember(
      [{ audienceType: 'all_members', organisationalUnitId: null }],
      new Set(),
    )
  ) {
    throw new Error('audience check failed');
  }
  if (!isReactionSummary({ reactionTotal: 1, myReaction: 'thankful' })) {
    throw new Error('summary shape failed');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  let persist;
  try {
    persist = await persistReactionRoundTrip(pool);
  } finally {
    await pool.end();
  }

  console.log('SMOKE_FEED_ENGAGEMENT_OK', {
    reactionTransitions: true,
    audienceChecks: true,
    summaryView: true,
    persist,
  });
}

main().catch((error) => {
  console.error('SMOKE_FEED_ENGAGEMENT_FAIL', error);
  process.exit(1);
});
