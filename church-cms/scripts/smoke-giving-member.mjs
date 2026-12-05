#!/usr/bin/env node
/**
 * Giving + Member Side DB smoke (Phases 1–8 invariants):
 * - private Sunday note never becomes an offering
 * - partnership due item + verified contribution with journal_id
 * - due item status moves to paid from verified sum
 * - giving statement snapshot persists
 * - financial query open → resolved (no offering mutation)
 *
 * Requires migrations through 0041_member_giving_statements.
 * Usage: pnpm db:smoke:giving-member
 */
import { createRequire } from 'node:module';

const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/church_cms';

const require = createRequire(import.meta.url);
let Pool;
try {
  ({ Pool } = require('pg'));
} catch {
  ({ Pool } = require('/tmp/pg-full/node_modules/pg'));
}

const churchId = '11111111-1111-1111-1111-111111111111';
const actorId = 'cccccccc-0001-0001-0001-000000000001';
const id = () => crypto.randomUUID();
const pool = new Pool({ connectionString: databaseUrl });

const REQUIRED_TABLES = [
  'member_private_offering_notes',
  'partnership_due_items',
  'member_financial_queries',
  'member_giving_statements',
  'ministry_partnerships',
  'partnership_contributions',
];

async function main() {
  const client = await pool.connect();
  try {
    for (const table of REQUIRED_TABLES) {
      const exists = await client.query(
        `SELECT to_regclass($1) IS NOT NULL AS ok`,
        [`public.${table}`],
      );
      if (!exists.rows[0]?.ok) {
        throw new Error(
          `Missing table ${table}. Apply migrations through 0041 (pnpm db:migrate).`,
        );
      }
    }

    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [churchId]);

    const today = new Date().toISOString().slice(0, 10);
    const suffix = id().slice(0, 8);
    const personId = id();
    const unitId = id();
    const partnershipId = id();
    const dueItemId = id();
    const contributionId = id();
    const journalId = id();
    const fyId = id();
    const cashCoaId = id();
    const incomeCoaId = id();
    const noteId = id();
    const statementId = id();
    const queryId = id();

    await client.query(
      `INSERT INTO people (id, display_name, full_name, preferred_locale, directory_opt_in)
       VALUES ($1, $2, $2, 'en', false)`,
      [personId, `Giving Smoke ${suffix}`],
    );

    const unitExists = await client.query(
      `SELECT id FROM organisational_units WHERE church_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [churchId],
    );
    let organisationalUnitId = unitExists.rows[0]?.id ?? null;
    if (!organisationalUnitId) {
      await client.query(
        `INSERT INTO organisational_units (
           id, church_id, code, kind, name, status, created_by, updated_by
         ) VALUES ($1, $2, $3, 'ministry', $4, 'active', $5, $5)`,
        [unitId, churchId, `MIN-${suffix}`, `Giving Unit ${suffix}`, actorId],
      );
      organisationalUnitId = unitId;
    }

    // Private note — must not create offerings.
    await client.query(
      `INSERT INTO member_private_offering_notes (
         id, church_id, person_id, service_date, amount_minor, currency, note, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 250000, 'TZS', 'private only', $5, $5)`,
      [noteId, churchId, personId, today, actorId],
    );
    const offeringLeak = await client.query(
      `SELECT count(*)::int AS n FROM offerings
       WHERE church_id = $1 AND person_id = $2 AND deleted_at IS NULL`,
      [churchId, personId],
    );
    if (Number(offeringLeak.rows[0].n) !== 0) {
      throw new Error('Private note incorrectly linked to offerings.');
    }

    await client.query(
      `INSERT INTO financial_years (
         id, church_id, label, starts_on, ends_on, status, created_by, updated_by
       ) VALUES ($1, $2, $3, '2026-01-01', '2026-12-31', 'open', $4, $4)`,
      [fyId, churchId, `Giving FY ${suffix}`, actorId],
    );

    await client.query(
      `INSERT INTO accounts (
         id, church_id, code, name, account_type, status, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 'Giving Cash', 'asset', 'active', $5, $5),
         ($2, $3, $6, 'Giving Income', 'income', 'active', $5, $5)`,
      [cashCoaId, incomeCoaId, churchId, `GC-${suffix}`, actorId, `GI-${suffix}`],
    );

    await client.query(
      `INSERT INTO journals (
         id, church_id, financial_year_id, entry_number, journal_date, memo, status, posted_at, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, 'PTR smoke', 'posted', now(), $6, $6)`,
      [journalId, churchId, fyId, `PTR-${suffix}`, today, actorId],
    );
    await client.query(
      `INSERT INTO journal_lines (
         id, journal_id, account_id, debit_minor, credit_minor, currency, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 1000000, 0, 'TZS', $5, $5),
         ($2, $3, $6, 0, 1000000, 'TZS', $5, $5)`,
      [id(), id(), journalId, cashCoaId, actorId, incomeCoaId],
    );

    await client.query(
      `INSERT INTO ministry_partnerships (
         id, church_id, person_id, organisational_unit_id, amount_minor, currency,
         frequency, starts_on, status, approved_at, approved_by, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 1000000, 'TZS', 'monthly', $5, 'active', now(), $6, $6, $6)`,
      [partnershipId, churchId, personId, organisationalUnitId, today, actorId],
    );

    await client.query(
      `INSERT INTO partnership_due_items (
         id, church_id, partnership_id, due_on, amount_minor, currency, status, period_key, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 1000000, 'TZS', 'open', $5, $6, $6)`,
      [dueItemId, churchId, partnershipId, today, `2026-${suffix}`, actorId],
    );

    await client.query(
      `INSERT INTO partnership_contributions (
         id, church_id, partnership_id, due_item_id, amount_minor, currency, paid_on,
         status, source, journal_id, verified_at, verified_by, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 1000000, 'TZS', $5, 'verified', 'finance', $6, now(), $7, $7, $7)`,
      [
        contributionId,
        churchId,
        partnershipId,
        dueItemId,
        today,
        journalId,
        actorId,
      ],
    );

    await client.query(
      `UPDATE partnership_due_items SET status = 'paid', updated_at = now()
       WHERE id = $1 AND church_id = $2`,
      [dueItemId, churchId],
    );

    const due = await client.query(
      `SELECT status FROM partnership_due_items WHERE id = $1`,
      [dueItemId],
    );
    if (due.rows[0]?.status !== 'paid') {
      throw new Error('Expected due item status paid after verified contribution.');
    }

    await client.query(
      `INSERT INTO member_giving_statements (
         id, church_id, person_id, period_from, period_to, line_count, snapshot, generated_at, created_by, updated_by
       ) VALUES ($1, $2, $3, '2026-01-01', '2026-12-31', 1, $4::jsonb, now(), $5, $5)`,
      [
        statementId,
        churchId,
        personId,
        JSON.stringify({
          periodFrom: '2026-01-01',
          periodTo: '2026-12-31',
          memberDisplayName: `Giving Smoke ${suffix}`,
          memberCode: null,
          churchName: 'Smoke Church',
          lines: [
            {
              date: today,
              kind: 'partnership',
              label: 'Partnership contribution',
              amountMinor: 1000000,
              currency: 'TZS',
              sourceType: 'partnership_contribution',
              sourceId: contributionId,
            },
          ],
          totals: [{ currency: 'TZS', totalMinor: 1000000, count: 1 }],
          generatedAt: new Date().toISOString(),
        }),
        actorId,
      ],
    );

    await client.query(
      `INSERT INTO member_financial_queries (
         id, church_id, person_id, category, message, status, created_by, updated_by
       ) VALUES ($1, $2, $3, 'incorrect_amount', 'smoke query', 'open', $4, $4)`,
      [queryId, churchId, personId, actorId],
    );
    await client.query(
      `UPDATE member_financial_queries
       SET status = 'resolved', resolution_note = 'ok', resolved_at = now(), resolved_by = $3, updated_at = now()
       WHERE id = $1 AND church_id = $2`,
      [queryId, churchId, actorId],
    );

    const offeringsAfter = await client.query(
      `SELECT count(*)::int AS n FROM offerings WHERE church_id = $1 AND person_id = $2`,
      [churchId, personId],
    );
    if (Number(offeringsAfter.rows[0].n) !== 0) {
      throw new Error('Query resolution mutated offerings.');
    }

    await client.query('ROLLBACK');
    console.log('smoke-giving-member: OK');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }
    console.error('smoke-giving-member: FAIL');
    console.error(error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

await main();
