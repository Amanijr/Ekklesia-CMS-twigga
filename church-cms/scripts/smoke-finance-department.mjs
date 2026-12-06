#!/usr/bin/env node
/**
 * Full Financial Department DB smoke (Phases 1–7 invariants):
 * - makeup FA + income category
 * - offering recorded → verified → posted (balanced journal)
 * - expense approve without post, then pay posts journal (payer ≠ approver)
 * - FA transfer posts balanced asset journal
 * - recon: beginning + cleared net = statement before complete
 * - budget submit → pending_approval → approved
 *
 * Requires migrations through 0039_account_reconciliations.
 * Usage: pnpm db:smoke:finance-department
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
const payerId = 'cccccccc-0001-0001-0001-000000000003';
const id = () => crypto.randomUUID();
const pool = new Pool({ connectionString: databaseUrl });

const REQUIRED_TABLES = [
  'financial_accounts',
  'finance_categories',
  'account_transfers',
  'account_reconciliations',
  'account_reconciliation_clears',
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
          `Missing table ${table}. Apply migrations through 0039 (pnpm db:migrate), then rematrix.`,
        );
      }
    }

    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [churchId]);

    const today = new Date().toISOString().slice(0, 10);
    const suffix = id().slice(0, 8);

    const fyId = id();
    const cashCoaId = id();
    const bankCoaId = id();
    const incomeCoaId = id();
    const expenseCoaId = id();
    const cashFaId = id();
    const bankFaId = id();
    const categoryId = id();
    const offeringId = id();
    const offeringJournalId = id();
    const expenseId = id();
    const expenseApprovalId = id();
    const expenseActionId = id();
    const expenseJournalId = id();
    const transferId = id();
    const transferJournalId = id();
    const reconId = id();
    const clearId = id();
    const budgetId = id();
    const budgetLineId = id();
    const budgetApprovalId = id();
    const personId = id();

    await client.query(
      `INSERT INTO financial_years (
         id, church_id, label, starts_on, ends_on, status, created_by, updated_by
       ) VALUES ($1, $2, $3, '2026-01-01', '2026-12-31', 'open', $4, $4)`,
      [fyId, churchId, `FD FY ${suffix}`, recorderId],
    );

    await client.query(
      `INSERT INTO accounts (
         id, church_id, code, name, account_type, status, created_by, updated_by
       ) VALUES
         ($1, $5, $6, 'FD Cash', 'asset', 'active', $7, $7),
         ($2, $5, $8, 'FD Bank', 'asset', 'active', $7, $7),
         ($3, $5, $9, 'FD Income', 'income', 'active', $7, $7),
         ($4, $5, $10, 'FD Expense', 'expense', 'active', $7, $7)`,
      [
        cashCoaId,
        bankCoaId,
        incomeCoaId,
        expenseCoaId,
        churchId,
        `CASH-${suffix}`,
        recorderId,
        `BANK-${suffix}`,
        `INC-${suffix}`,
        `EXP-${suffix}`,
      ],
    );

    await client.query(
      `INSERT INTO financial_accounts (
         id, church_id, code, name, kind, ledger_account_id, currency, status, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 'FD Cash box', 'cash', $5, 'TZS', 'active', $7, $7),
         ($2, $3, $6, 'FD Main bank', 'bank', $8, 'TZS', 'active', $7, $7)`,
      [
        cashFaId,
        bankFaId,
        churchId,
        `FAC-${suffix}`,
        cashCoaId,
        `FAB-${suffix}`,
        recorderId,
        bankCoaId,
      ],
    );

    await client.query(
      `INSERT INTO finance_categories (
         id, church_id, kind, code, name, default_account_id, status, created_by, updated_by
       ) VALUES ($1, $2, 'income', $3, 'FD Tithes', $4, 'active', $5, $5)`,
      [categoryId, churchId, `TITHE-${suffix}`, incomeCoaId, recorderId],
    );

    await client.query(
      `INSERT INTO people (id, display_name, full_name, preferred_locale, directory_opt_in)
       VALUES ($1, 'FD Giver', 'FD Giver', 'en', false)
       ON CONFLICT DO NOTHING`,
      [personId],
    );

    // --- Offering: recorded → verified → posted ---
    await client.query(
      `INSERT INTO offerings (
         id, church_id, service_date, amount_minor, currency, status,
         category_id, financial_account_id, income_account_id, deposit_account_id,
         payment_method, person_id, created_by, updated_by
       ) VALUES (
         $1, $2, $3, 50000, 'TZS', 'recorded',
         $4, $5, $6, $7, 'cash', $8, $9, $9
       )`,
      [
        offeringId,
        churchId,
        today,
        categoryId,
        cashFaId,
        incomeCoaId,
        cashCoaId,
        personId,
        recorderId,
      ],
    );
    await client.query(
      `UPDATE offerings SET
         status = 'verified',
         verified_at = now(),
         verified_by = $2,
         updated_by = $2
       WHERE id = $1`,
      [offeringId, verifierId],
    );
    await client.query(
      `INSERT INTO journals (
         id, church_id, financial_year_id, entry_number, journal_date, memo,
         status, posted_at, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, 'FD offering post', 'posted', now(), $6, $6)`,
      [offeringJournalId, churchId, fyId, `OFF-${suffix}`, today, recorderId],
    );
    await client.query(
      `INSERT INTO journal_lines (
         id, journal_id, account_id, debit_minor, credit_minor, currency, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 50000, 0, 'TZS', $5, $5),
         ($2, $3, $6, 0, 50000, 'TZS', $5, $5)`,
      [id(), id(), offeringJournalId, cashCoaId, recorderId, incomeCoaId],
    );
    await client.query(
      `UPDATE offerings SET status = 'posted', journal_id = $2, updated_by = $3 WHERE id = $1`,
      [offeringId, offeringJournalId, recorderId],
    );

    // --- Expense: approve ≠ pay ---
    await client.query(
      `INSERT INTO expenses (
         id, church_id, amount_minor, currency, expense_date, purpose, status,
         account_id, payment_account_id, financial_account_id, created_by, updated_by
       ) VALUES (
         $1, $2, 12000, 'TZS', $3, 'FD supplies', 'pending_approval',
         $4, $5, $6, $7, $7
       )`,
      [expenseId, churchId, today, expenseCoaId, cashCoaId, cashFaId, recorderId],
    );
    await client.query(
      `INSERT INTO approval_requests (
         id, church_id, subject_type, subject_id, requested_by_user_id, status, created_by, updated_by
       ) VALUES ($1, $2, 'expense', $3, $4, 'pending', $4, $4)`,
      [expenseApprovalId, churchId, expenseId, recorderId],
    );
    await client.query(
      `INSERT INTO approval_actions (id, approval_request_id, actor_user_id, action, note)
       VALUES ($1, $2, $3, 'approve', 'FD smoke')`,
      [expenseActionId, expenseApprovalId, verifierId],
    );
    await client.query(
      `UPDATE approval_requests SET status = 'approved', updated_by = $2 WHERE id = $1`,
      [expenseApprovalId, verifierId],
    );
    await client.query(
      `UPDATE expenses SET status = 'approved', updated_by = $2 WHERE id = $1`,
      [expenseId, verifierId],
    );
    // Pay step (payer ≠ approver)
    if (payerId === verifierId) {
      throw new Error('SoD fixture broken: payer must differ from approver');
    }
    await client.query(
      `INSERT INTO journals (
         id, church_id, financial_year_id, entry_number, journal_date, memo,
         status, posted_at, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, 'FD expense pay', 'posted', now(), $6, $6)`,
      [expenseJournalId, churchId, fyId, `EXP-${suffix}`, today, payerId],
    );
    await client.query(
      `INSERT INTO journal_lines (
         id, journal_id, account_id, debit_minor, credit_minor, currency, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 12000, 0, 'TZS', $5, $5),
         ($2, $3, $6, 0, 12000, 'TZS', $5, $5)`,
      [id(), id(), expenseJournalId, expenseCoaId, payerId, cashCoaId],
    );
    await client.query(
      `UPDATE expenses SET
         status = 'posted',
         journal_id = $2,
         paid_at = now(),
         paid_by = $3,
         updated_by = $3
       WHERE id = $1`,
      [expenseId, expenseJournalId, payerId],
    );

    // --- Transfer cash → bank ---
    await client.query(
      `INSERT INTO journals (
         id, church_id, financial_year_id, entry_number, journal_date, memo,
         status, posted_at, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, 'FD transfer', 'posted', now(), $6, $6)`,
      [transferJournalId, churchId, fyId, `XFER-${suffix}`, today, recorderId],
    );
    await client.query(
      `INSERT INTO journal_lines (
         id, journal_id, account_id, debit_minor, credit_minor, currency, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 20000, 0, 'TZS', $5, $5),
         ($2, $3, $6, 0, 20000, 'TZS', $5, $5)`,
      [id(), id(), transferJournalId, bankCoaId, recorderId, cashCoaId],
    );
    await client.query(
      `INSERT INTO account_transfers (
         id, church_id, from_financial_account_id, to_financial_account_id,
         amount_minor, currency, transfer_date, journal_id, status, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, 20000, 'TZS', $5, $6, 'posted', $7, $7)`,
      [transferId, churchId, cashFaId, bankFaId, today, transferJournalId, recorderId],
    );

    // --- Reconciliation on bank FA (clear the transfer debit line) ---
    const bankLine = await client.query(
      `SELECT jl.id, jl.debit_minor, jl.credit_minor
       FROM journal_lines jl
       WHERE jl.journal_id = $1 AND jl.account_id = $2
       LIMIT 1`,
      [transferJournalId, bankCoaId],
    );
    const clearedLineId = bankLine.rows[0]?.id;
    if (!clearedLineId) throw new Error('missing transfer bank line');
    const clearedNet = Number(bankLine.rows[0].debit_minor) - Number(bankLine.rows[0].credit_minor);
    const beginning = 0;
    const statement = beginning + clearedNet;

    await client.query(
      `INSERT INTO account_reconciliations (
         id, church_id, financial_account_id, statement_date,
         statement_balance_minor, beginning_balance_minor, currency, status, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, 'TZS', 'open', $7, $7)`,
      [reconId, churchId, bankFaId, today, statement, beginning, recorderId],
    );
    await client.query(
      `INSERT INTO account_reconciliation_clears (
         id, church_id, reconciliation_id, journal_line_id, created_by
       ) VALUES ($1, $2, $3, $4, $5)`,
      [clearId, churchId, reconId, clearedLineId, recorderId],
    );
    const diff = beginning + clearedNet - statement;
    if (diff !== 0) throw new Error(`recon out of balance: ${diff}`);
    await client.query(
      `UPDATE account_reconciliations SET
         status = 'completed',
         completed_at = now(),
         completed_by = $2,
         updated_by = $2
       WHERE id = $1`,
      [reconId, recorderId],
    );

    // --- Budget approve ---
    await client.query(
      `INSERT INTO budgets (
         id, church_id, financial_year_id, name, period_kind, period_key,
         status, created_by, updated_by
       ) VALUES ($1, $2, $3, 'FD Budget', 'yearly', '2026', 'draft', $4, $4)`,
      [budgetId, churchId, fyId, recorderId],
    );
    await client.query(
      `INSERT INTO budget_lines (id, budget_id, account_id, amount_minor, created_by, updated_by)
       VALUES ($1, $2, $3, 100000, $4, $4)`,
      [budgetLineId, budgetId, expenseCoaId, recorderId],
    );
    await client.query(
      `INSERT INTO approval_requests (
         id, church_id, subject_type, subject_id, requested_by_user_id, status, created_by, updated_by
       ) VALUES ($1, $2, 'budget', $3, $4, 'pending', $4, $4)`,
      [budgetApprovalId, churchId, budgetId, recorderId],
    );
    await client.query(
      `UPDATE budgets SET status = 'pending_approval', updated_by = $2 WHERE id = $1`,
      [budgetId, recorderId],
    );
    await client.query(
      `INSERT INTO approval_actions (id, approval_request_id, actor_user_id, action)
       VALUES ($1, $2, $3, 'approve')`,
      [id(), budgetApprovalId, verifierId],
    );
    await client.query(
      `UPDATE approval_requests SET status = 'approved', updated_by = $2 WHERE id = $1`,
      [budgetApprovalId, verifierId],
    );
    await client.query(
      `UPDATE budgets SET status = 'approved', updated_by = $2 WHERE id = $1`,
      [budgetId, verifierId],
    );

    const check = await client.query(
      `SELECT
         (SELECT status FROM offerings WHERE id = $1) AS offering_status,
         (SELECT person_id IS NOT NULL FROM offerings WHERE id = $1) AS offering_has_person,
         (SELECT journal_id IS NOT NULL FROM offerings WHERE id = $1) AS offering_posted,
         (SELECT status FROM expenses WHERE id = $2) AS expense_status,
         (SELECT paid_by FROM expenses WHERE id = $2) AS expense_payer,
         (SELECT actor_user_id FROM approval_actions WHERE approval_request_id = $3) AS expense_approver,
         (SELECT status FROM account_transfers WHERE id = $4) AS transfer_status,
         (SELECT status FROM account_reconciliations WHERE id = $5) AS recon_status,
         (SELECT status FROM budgets WHERE id = $6) AS budget_status,
         (SELECT coalesce(sum(debit_minor),0) = coalesce(sum(credit_minor),0)
            FROM journal_lines WHERE journal_id = $7) AS offering_journal_balanced,
         (SELECT coalesce(sum(debit_minor),0) = coalesce(sum(credit_minor),0)
            FROM journal_lines WHERE journal_id = $8) AS expense_journal_balanced,
         (SELECT coalesce(sum(debit_minor),0) = coalesce(sum(credit_minor),0)
            FROM journal_lines WHERE journal_id = $9) AS transfer_journal_balanced
      `,
      [
        offeringId,
        expenseId,
        expenseApprovalId,
        transferId,
        reconId,
        budgetId,
        offeringJournalId,
        expenseJournalId,
        transferJournalId,
      ],
    );
    const row = check.rows[0];
    if (row.offering_status !== 'posted' || !row.offering_posted) {
      throw new Error('offering not posted');
    }
    if (!row.offering_has_person) throw new Error('tithe person_id should persist in DB');
    if (row.expense_status !== 'posted') throw new Error('expense not paid/posted');
    if (row.expense_payer === row.expense_approver) {
      throw new Error('SoD fail: payer equals approver');
    }
    if (row.transfer_status !== 'posted') throw new Error('transfer not posted');
    if (row.recon_status !== 'completed') throw new Error('recon not completed');
    if (row.budget_status !== 'approved') throw new Error('budget not approved');
    if (!row.offering_journal_balanced || !row.expense_journal_balanced || !row.transfer_journal_balanced) {
      throw new Error('journal lines must balance');
    }

    await client.query('ROLLBACK');
    console.log('SMOKE_FINANCE_DEPARTMENT_OK', {
      offering_status: row.offering_status,
      expense_status: row.expense_status,
      sod_pay_ne_approve: row.expense_payer !== row.expense_approver,
      transfer_status: row.transfer_status,
      recon_status: row.recon_status,
      budget_status: row.budget_status,
      journals_balanced: true,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('SMOKE_FINANCE_DEPARTMENT_FAIL', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
