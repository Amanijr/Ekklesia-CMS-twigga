#!/usr/bin/env node
/**
 * P1 Church Projects fundraising DB smoke:
 * - voluntary_commitment project + commitment (not income)
 * - pending contribution → verify posts balanced journal + journal_id
 * - SoD: recorder ≠ verifier
 * - posted income ≠ commitment total
 * - expenses.project_id column present
 *
 * Requires migrations through 0042_project_fundraising.
 * Usage: pnpm db:smoke:project-fundraising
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
const recorderId = 'cccccccc-0001-0001-0001-000000000003'; // finance@
const verifierId = 'cccccccc-0001-0001-0001-000000000001'; // admin
const id = () => crypto.randomUUID();
const pool = new Pool({ connectionString: databaseUrl });

const REQUIRED = [
  'projects',
  'project_contributions',
  'project_commitments',
];

async function main() {
  const client = await pool.connect();
  try {
    for (const table of REQUIRED) {
      const exists = await client.query(
        `SELECT to_regclass($1) IS NOT NULL AS ok`,
        [`public.${table}`],
      );
      if (!exists.rows[0]?.ok) {
        throw new Error(
          `Missing table ${table}. Apply migrations through 0042 (pnpm db:migrate).`,
        );
      }
    }

    const col = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'expenses' AND column_name = 'project_id'`,
    );
    if (!col.rowCount) {
      throw new Error('expenses.project_id missing — apply 0042_project_fundraising');
    }

    const policyCol = await client.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_name = 'projects' AND column_name = 'contribution_policy'`,
    );
    if (!policyCol.rowCount) {
      throw new Error('projects.contribution_policy missing — apply 0042');
    }

    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [churchId]);

    const today = new Date().toISOString().slice(0, 10);
    const suffix = id().slice(0, 8);

    const personId = id();
    const projectId = id();
    const commitmentId = id();
    const contributionId = id();
    const journalId = id();
    const fyId = id();
    const cashCoaId = id();
    const incomeCoaId = id();
    const fundId = id();

    await client.query(
      `INSERT INTO people (id, display_name, full_name, preferred_locale, directory_opt_in)
       VALUES ($1, $2, $2, 'en', false)`,
      [personId, `Project Smoke ${suffix}`],
    );

    await client.query(
      `INSERT INTO funds (id, church_id, code, name, fund_type, status, created_by, updated_by)
       VALUES ($1, $2, $3, $4, 'restricted', 'active', $5, $5)`,
      [fundId, churchId, `PRF-${suffix}`, `Project Fund ${suffix}`, recorderId],
    );

    await client.query(
      `INSERT INTO financial_years (id, church_id, label, starts_on, ends_on, status, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, 'open', $6, $6)`,
      [
        fyId,
        churchId,
        `FY-PRJ-${suffix}`,
        `${today.slice(0, 4)}-01-01`,
        `${today.slice(0, 4)}-12-31`,
        recorderId,
      ],
    );

    await client.query(
      `INSERT INTO accounts (id, church_id, code, name, account_type, status, created_by, updated_by)
       VALUES
         ($1, $2, $3, 'Project cash', 'asset', 'active', $5, $5),
         ($4, $2, $6, 'Project income', 'income', 'active', $5, $5)`,
      [
        cashCoaId,
        churchId,
        `CASH-P-${suffix}`,
        incomeCoaId,
        recorderId,
        `INC-P-${suffix}`,
      ],
    );

    await client.query(
      `INSERT INTO projects (
         id, church_id, fund_id, code, name, contribution_policy,
         target_amount_minor, currency, status, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, 'voluntary_commitment', 5000000, 'TZS', 'active', $6, $6)`,
      [projectId, churchId, fundId, `BLDG-${suffix}`, `Building ${suffix}`, recorderId],
    );

    // Commitment is NOT income
    await client.query(
      `INSERT INTO project_commitments (
         id, project_id, person_id, amount_minor, currency, status, created_by, updated_by
       ) VALUES ($1, $2, $3, 1000000, 'TZS', 'open', $4, $4)`,
      [commitmentId, projectId, personId, recorderId],
    );

    const committed = await client.query(
      `SELECT coalesce(sum(amount_minor),0)::int AS total FROM project_commitments
       WHERE project_id = $1 AND status <> 'cancelled' AND deleted_at IS NULL`,
      [projectId],
    );
    if (Number(committed.rows[0].total) !== 1_000_000) {
      throw new Error('Commitment total mismatch');
    }

    // Pending contribution recorded by finance officer
    await client.query(
      `INSERT INTO project_contributions (
         id, project_id, person_id, commitment_id, amount_minor, currency,
         contributed_on, status, recorded_by_user_id, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 400000, 'TZS', $5, 'pending', $6, $6, $6)`,
      [contributionId, projectId, personId, commitmentId, today, recorderId],
    );

    // SoD: verifier must differ
    if (recorderId === verifierId) {
      throw new Error('Smoke fixture requires distinct recorder and verifier');
    }

    // Verify + post journal (steward)
    await client.query(
      `INSERT INTO journals (
         id, church_id, financial_year_id, entry_number, journal_date, memo, status,
         posted_at, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, 'posted', now(), $7, $7)`,
      [
        journalId,
        churchId,
        fyId,
        `PRJ-${contributionId.replace(/-/g, '').slice(0, 12)}`,
        today,
        `Project contribution BLDG-${suffix}`,
        verifierId,
      ],
    );
    await client.query(
      `INSERT INTO journal_lines (
         id, journal_id, account_id, fund_id, debit_minor, credit_minor, currency
       ) VALUES
         ($1, $2, $3, $4, 400000, 0, 'TZS'),
         ($5, $2, $6, $4, 0, 400000, 'TZS')`,
      [id(), journalId, cashCoaId, fundId, id(), incomeCoaId],
    );

    const bal = await client.query(
      `SELECT
         coalesce(sum(debit_minor),0)::int AS debits,
         coalesce(sum(credit_minor),0)::int AS credits
       FROM journal_lines WHERE journal_id = $1`,
      [journalId],
    );
    if (bal.rows[0].debits !== bal.rows[0].credits) {
      throw new Error('Project journal is unbalanced');
    }
    if (bal.rows[0].debits !== 400_000) {
      throw new Error('Unexpected journal amount');
    }

    await client.query(
      `UPDATE project_contributions SET
         status = 'posted',
         journal_id = $2,
         verified_by_user_id = $3,
         verified_at = now(),
         updated_by = $3,
         updated_at = now()
       WHERE id = $1`,
      [contributionId, journalId, verifierId],
    );

    await client.query(
      `UPDATE project_commitments SET status = 'partial', updated_by = $2, updated_at = now()
       WHERE id = $1`,
      [commitmentId, verifierId],
    );

    const posted = await client.query(
      `SELECT coalesce(sum(amount_minor),0)::int AS total FROM project_contributions
       WHERE project_id = $1 AND status = 'posted' AND deleted_at IS NULL`,
      [projectId],
    );
    const pending = await client.query(
      `SELECT coalesce(sum(amount_minor),0)::int AS total FROM project_contributions
       WHERE project_id = $1 AND status = 'pending' AND deleted_at IS NULL`,
      [projectId],
    );

    if (Number(posted.rows[0].total) !== 400_000) {
      throw new Error('Posted income should be 400000');
    }
    if (Number(pending.rows[0].total) !== 0) {
      throw new Error('No pending should remain');
    }
    if (Number(posted.rows[0].total) === Number(committed.rows[0].total)) {
      throw new Error('Posted income must stay separate from commitment total');
    }

    const linked = await client.query(
      `SELECT journal_id, verified_by_user_id, recorded_by_user_id
       FROM project_contributions WHERE id = $1`,
      [contributionId],
    );
    if (linked.rows[0].journal_id !== journalId) {
      throw new Error('journal_id not linked');
    }
    if (linked.rows[0].verified_by_user_id === linked.rows[0].recorded_by_user_id) {
      throw new Error('SoD violated: verifier equals recorder');
    }

    // required policy column accepts the enum value at DB (service blocks enablement)
    const requiredProjectId = id();
    await client.query(
      `INSERT INTO projects (
         id, church_id, code, name, contribution_policy, currency, status, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 'required', 'TZS', 'active', $5, $5)`,
      [requiredProjectId, churchId, `REQ-${suffix}`, `Required blocked ${suffix}`, recorderId],
    );
    const req = await client.query(
      `SELECT contribution_policy FROM projects WHERE id = $1`,
      [requiredProjectId],
    );
    if (req.rows[0].contribution_policy !== 'required') {
      throw new Error('required policy column failed');
    }

    // Posted project gift is statement-eligible (person attributed)
    const stmtEligible = await client.query(
      `SELECT pc.id, p.name AS project_name
       FROM project_contributions pc
       JOIN projects p ON p.id = pc.project_id
       WHERE pc.id = $1 AND pc.status = 'posted' AND pc.person_id = $2`,
      [contributionId, personId],
    );
    if (!stmtEligible.rowCount) {
      throw new Error('Posted project contribution not statement-eligible');
    }

    // Lifecycle close + disposition to unrestricted (no silent rewrite of journals)
    const generalFund = await client.query(
      `SELECT id FROM funds
       WHERE church_id = $1 AND fund_type = 'unrestricted' AND deleted_at IS NULL
       ORDER BY code = 'GENERAL' DESC LIMIT 1`,
      [churchId],
    );
    let dispositionFundId = generalFund.rows[0]?.id ?? null;
    if (!dispositionFundId) {
      dispositionFundId = id();
      await client.query(
        `INSERT INTO funds (id, church_id, code, name, fund_type, status, created_by, updated_by)
         VALUES ($1, $2, $3, 'General Fund', 'unrestricted', 'active', $4, $4)`,
        [dispositionFundId, churchId, `GEN-${suffix}`, verifierId],
      );
    }

    await client.query(
      `UPDATE projects SET
         status = 'closed',
         closed_at = now(),
         closed_by_user_id = $2,
         disposition_to_fund_id = $3,
         disposition_note = $4,
         updated_by = $2,
         updated_at = now()
       WHERE id = $1`,
      [
        projectId,
        verifierId,
        dispositionFundId,
        'Remaining restricted project designation released to GENERAL on close',
      ],
    );
    const closed = await client.query(
      `SELECT status, disposition_to_fund_id, disposition_note FROM projects WHERE id = $1`,
      [projectId],
    );
    if (closed.rows[0].status !== 'closed') throw new Error('project not closed');
    if (closed.rows[0].disposition_to_fund_id !== dispositionFundId) {
      throw new Error('disposition fund not recorded');
    }
    if (!closed.rows[0].disposition_note) {
      throw new Error('disposition note required');
    }

    // Restricted fund column still present on project — history not silently rewritten
    const fundStill = await client.query(`SELECT fund_id FROM projects WHERE id = $1`, [
      projectId,
    ]);
    if (fundStill.rows[0].fund_id !== fundId) {
      throw new Error('close must not silently rewrite project.fund_id');
    }

    await client.query('ROLLBACK');
    console.log('smoke-project-fundraising: OK');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    console.error('smoke-project-fundraising: FAIL');
    console.error(err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
