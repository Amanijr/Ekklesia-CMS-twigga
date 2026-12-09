/** Stage 4 — funds, accounts, journals, offerings, pledges, budgets, projects. */
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { churches } from '@/modules/churches/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { people } from '@/modules/people/db-schema';
import { households } from '@/modules/households/db-schema';
import { mediaAssets } from '@/modules/platform/db-schema';
import { auditColumns } from '@/platform/db/columns';

/** Chart of accounts node. Amounts elsewhere are integer minor units. */

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    // asset | liability | equity | income | expense
    accountType: text('account_type').notNull(),
    parentId: uuid('parent_id').references((): AnyPgColumn => accounts.id),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('accounts_church_code_uidx').on(table.churchId, table.code),
  ],
);

/** Fiscal period (catalog: FiscalPeriod). */
export const financialYears = pgTable(
  'financial_years',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    label: text('label').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    // open | closed
    status: text('status').notNull().default('open'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('financial_years_church_label_uidx').on(table.churchId, table.label),
  ],
);

export const funds = pgTable(
  'funds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    // unrestricted | restricted | designated
    fundType: text('fund_type').notNull().default('unrestricted'),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [uniqueIndex('funds_church_code_uidx').on(table.churchId, table.code)],
);

/**
 * Where money sits (bank / cash / mobile money) — distinct from CoA.
 * Always points at an asset ledger account for posting.
 */
export const financialAccounts = pgTable(
  'financial_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    // bank | cash | mobile_money
    kind: text('kind').notNull(),
    ledgerAccountId: uuid('ledger_account_id')
      .notNull()
      .references(() => accounts.id),
    currency: text('currency').notNull().default('TZS'),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('financial_accounts_church_code_uidx').on(table.churchId, table.code),
  ],
);

/**
 * Church-facing income/expense labels that map to CoA (+ optional fund).
 */
export const financeCategories = pgTable(
  'finance_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    // income | expense
    kind: text('kind').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    defaultAccountId: uuid('default_account_id')
      .notNull()
      .references(() => accounts.id),
    defaultFundId: uuid('default_fund_id').references(() => funds.id),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('finance_categories_church_kind_code_uidx').on(
      table.churchId,
      table.kind,
      table.code,
    ),
  ],
);

export const journals = pgTable(
  'journals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    financialYearId: uuid('financial_year_id')
      .notNull()
      .references(() => financialYears.id),
    entryNumber: text('entry_number').notNull(),
    journalDate: date('journal_date').notNull(),
    memo: text('memo'),
    paymentMethod: text('payment_method'),
    reversesEntryId: uuid('reverses_entry_id').references((): AnyPgColumn => journals.id),
    // draft | posted | reversed
    status: text('status').notNull().default('draft'),
    postedAt: timestamp('posted_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('journals_church_entry_number_uidx').on(
      table.churchId,
      table.entryNumber,
    ),
  ],
);

export const journalLines = pgTable('journal_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  journalId: uuid('journal_id')
    .notNull()
    .references(() => journals.id),
  accountId: uuid('account_id')
    .notNull()
    .references(() => accounts.id),
  fundId: uuid('fund_id').references(() => funds.id),
  debitMinor: integer('debit_minor').notNull().default(0),
  creditMinor: integer('credit_minor').notNull().default(0),
  currency: text('currency').notNull().default('TZS'),
  memo: text('memo'),
  ...auditColumns,
});

/** Bank / cash / momo statement reconciliation session. */
export const accountReconciliations = pgTable('account_reconciliations', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  financialAccountId: uuid('financial_account_id')
    .notNull()
    .references(() => financialAccounts.id),
  statementDate: date('statement_date').notNull(),
  statementBalanceMinor: integer('statement_balance_minor').notNull(),
  beginningBalanceMinor: integer('beginning_balance_minor').notNull().default(0),
  currency: text('currency').notNull().default('TZS'),
  // open | completed | cancelled
  status: text('status').notNull().default('open'),
  note: text('note'),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  completedBy: uuid('completed_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedByUserId: uuid('approved_by_user_id'),
  ...auditColumns,
});

/** Journal lines marked cleared on a reconciliation (immutable once completed). */
export const accountReconciliationClears = pgTable('account_reconciliation_clears', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  reconciliationId: uuid('reconciliation_id')
    .notNull()
    .references(() => accountReconciliations.id),
  journalLineId: uuid('journal_line_id')
    .notNull()
    .references(() => journalLines.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid('created_by'),
});

/** Move money between financial accounts (bank ↔ cash ↔ momo). */
export const accountTransfers = pgTable('account_transfers', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  fromFinancialAccountId: uuid('from_financial_account_id')
    .notNull()
    .references(() => financialAccounts.id),
  toFinancialAccountId: uuid('to_financial_account_id')
    .notNull()
    .references(() => financialAccounts.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  transferDate: date('transfer_date').notNull(),
  memo: text('memo'),
  reference: text('reference'),
  journalId: uuid('journal_id').references(() => journals.id),
  // posted | reversed
  status: text('status').notNull().default('posted'),
  ...auditColumns,
});

export const offerings = pgTable('offerings', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  serviceDate: date('service_date').notNull(),
  fundId: uuid('fund_id').references(() => funds.id),
  /** Credit / income GL account when posting. */
  incomeAccountId: uuid('income_account_id').references(() => accounts.id),
  /** Debit / cash-bank deposit account when posting. */
  depositAccountId: uuid('deposit_account_id').references(() => accounts.id),
  /** Church-facing income category (optional). */
  categoryId: uuid('category_id').references(() => financeCategories.id),
  /** Receiving financial account (bank/cash/momo). */
  financialAccountId: uuid('financial_account_id').references(
    () => financialAccounts.id,
  ),
  /** cash | bank_transfer | mobile_money | cheque | other */
  paymentMethod: text('payment_method'),
  /** External receipt / momo / cheque reference. */
  reference: text('reference'),
  /**
   * Optional giver attribution (tithe privacy).
   * Redact in API responses unless actor has people:read_restricted.
   */
  personId: uuid('person_id').references(() => people.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  note: text('note'),
  // recorded | verified | posted | rejected
  status: text('status').notNull().default('recorded'),
  journalId: uuid('journal_id').references(() => journals.id),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  verifiedBy: uuid('verified_by'),
  verificationNote: text('verification_note'),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
  rejectedBy: uuid('rejected_by'),
  rejectionReason: text('rejection_reason'),
  attachmentMediaId: uuid('attachment_media_id'),
  ...auditColumns,
});

export const pledges = pgTable('pledges', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  personId: uuid('person_id').references(() => people.id),
  householdId: uuid('household_id').references(() => households.id),
  fundId: uuid('fund_id').references(() => funds.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  dueOn: date('due_on'),
  // open | partial | fulfilled | cancelled
  status: text('status').notNull().default('open'),
  ...auditColumns,
});

export const pledgeApplications = pgTable('pledge_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  pledgeId: uuid('pledge_id')
    .notNull()
    .references(() => pledges.id),
  journalId: uuid('journal_id')
    .notNull()
    .references(() => journals.id),
  amountMinor: integer('amount_minor').notNull(),
  ...auditColumns,
});

export const pledgeFollowUps = pgTable('pledge_follow_ups', {
  id: uuid('id').primaryKey().defaultRandom(),
  pledgeId: uuid('pledge_id')
    .notNull()
    .references(() => pledges.id),
  userId: uuid('user_id').notNull(),
  note: text('note'),
  followedUpAt: timestamp('followed_up_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Disbursement / expense request (needs approval; pay is a separate step). */
export const expenses = pgTable('expenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  organisationalUnitId: uuid('organisational_unit_id').references(
    () => organisationalUnits.id,
  ),
  accountId: uuid('account_id').references(() => accounts.id),
  /** Credit / cash-bank side used when paying (ledger post). */
  paymentAccountId: uuid('payment_account_id').references(() => accounts.id),
  /** Church-facing expense category (optional). */
  categoryId: uuid('category_id').references(() => financeCategories.id),
  /** Paying financial account (bank/cash/momo). */
  financialAccountId: uuid('financial_account_id').references(
    () => financialAccounts.id,
  ),
  fundId: uuid('fund_id').references(() => funds.id),
  /** FK to projects — declared without .references to avoid forward-ref TDZ. */
  projectId: uuid('project_id'),
  /** FK to suppliers — see suppliers table (forward-safe). */
  supplierId: uuid('supplier_id'),
  reimbursementPersonId: uuid('reimbursement_person_id').references(() => people.id),
  attachmentMediaId: uuid('attachment_media_id'),
  isRecurring: boolean('is_recurring').notNull().default(false),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  expenseDate: date('expense_date').notNull(),
  purpose: text('purpose'),
  // draft | pending_approval | approved | rejected | posted
  status: text('status').notNull().default('draft'),
  journalId: uuid('journal_id').references(() => journals.id),
  paymentMethod: text('payment_method'),
  paymentReference: text('payment_reference'),
  paymentAttachmentMediaId: uuid('payment_attachment_media_id'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  paidBy: uuid('paid_by'),
  ...auditColumns,
});

export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    financialYearId: uuid('financial_year_id')
      .notNull()
      .references(() => financialYears.id),
    fundId: uuid('fund_id').references(() => funds.id),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    name: text('name').notNull(),
    /** monthly | quarterly | yearly */
    periodKind: text('period_kind').notNull().default('yearly'),
    /** e.g. 2026-03, 2026-Q1, 2026 */
    periodKey: text('period_key').notNull().default(''),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    status: text('status').notNull().default('draft'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('budgets_church_year_name_uidx').on(
      table.churchId,
      table.financialYearId,
      table.name,
    ),
  ],
);

export const budgetLines = pgTable(
  'budget_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    amountMinor: integer('amount_minor').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('budget_lines_budget_account_uidx').on(table.budgetId, table.accountId),
  ],
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    fundId: uuid('fund_id').references(() => funds.id),
    budgetId: uuid('budget_id').references(() => budgets.id),
    ownerPersonId: uuid('owner_person_id').references(() => people.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    purpose: text('purpose'),
    /** voluntary | voluntary_commitment | required (required blocked in v1 service) */
    contributionPolicy: text('contribution_policy').notNull().default('voluntary'),
    targetAmountMinor: integer('target_amount_minor'),
    currency: text('currency').notNull().default('TZS'),
    // draft | pending_approval | active | closed
    status: text('status').notNull().default('active'),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedByUserId: uuid('closed_by_user_id'),
    dispositionToFundId: uuid('disposition_to_fund_id').references(() => funds.id),
    dispositionNote: text('disposition_note'),
    dispositionJournalId: uuid('disposition_journal_id').references(() => journals.id),
    accountabilityReport: text('accountability_report'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('projects_church_code_uidx').on(table.churchId, table.code),
  ],
);

/** Photos / images that explain a project to members. */
export const projectMedia = pgTable(
  'project_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    mediaAssetId: uuid('media_asset_id')
      .notNull()
      .references(() => mediaAssets.id),
    sortOrder: integer('sort_order').notNull().default(0),
    caption: text('caption'),
    ...auditColumns,
  },
  (table) => [
    index('project_media_project_idx').on(table.projectId),
    uniqueIndex('project_media_project_asset_uidx')
      .on(table.projectId, table.mediaAssetId)
      .where(sql`${table.deletedAt} is null`),
  ],
);

export const projectAssignments = pgTable(
  'project_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    role: text('role'),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('project_assignments_project_person_uidx').on(
      table.projectId,
      table.personId,
    ),
  ],
);

/** Member volunteer interest (pending until leader accepts/declines). */
export const projectInterestRequests = pgTable(
  'project_interest_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    note: text('note'),
    // pending | accepted | declined | withdrawn
    status: text('status').notNull().default('pending'),
    decidedByUserId: uuid('decided_by_user_id'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
    resultingAssignmentId: uuid('resulting_assignment_id').references(
      () => projectAssignments.id,
    ),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('project_interest_requests_open_uidx')
      .on(table.projectId, table.personId)
      .where(sql`${table.status} = 'pending' AND ${table.deletedAt} is null`),
  ],
);

export const projectCommitments = pgTable(
  'project_commitments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('TZS'),
    // open | partial | fulfilled | cancelled
    status: text('status').notNull().default('open'),
    dueOn: date('due_on'),
    ...auditColumns,
  },
  (table) => [
    index('project_commitments_project_person_idx').on(
      table.projectId,
      table.personId,
    ),
  ],
);

export const projectContributions = pgTable('project_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id),
  personId: uuid('person_id').references(() => people.id),
  commitmentId: uuid('commitment_id').references(() => projectCommitments.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  contributedOn: date('contributed_on').notNull(),
  // pending | posted | rejected
  status: text('status').notNull().default('pending'),
  paymentReference: text('payment_reference'),
  paymentMethod: text('payment_method'),
  recordedByUserId: uuid('recorded_by_user_id'),
  verifiedByUserId: uuid('verified_by_user_id'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  rejectedReason: text('rejected_reason'),
  journalId: uuid('journal_id').references(() => journals.id),
  ...auditColumns,
});

/** Generic approval workflow (expenses, budgets, announcements, …). */
export const approvalRequests = pgTable('approval_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  subjectType: text('subject_type').notNull(),
  subjectId: uuid('subject_id').notNull(),
  requestedByUserId: uuid('requested_by_user_id').notNull(),
  // pending | approved | rejected | changes_requested | cancelled
  status: text('status').notNull().default('pending'),
  currentStep: integer('current_step').notNull().default(1),
  submissionNote: text('submission_note'),
  attachmentMediaId: uuid('attachment_media_id'),
  ...auditColumns,
});

export const approvalActions = pgTable('approval_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  approvalRequestId: uuid('approval_request_id')
    .notNull()
    .references(() => approvalRequests.id),
  actorUserId: uuid('actor_user_id').notNull(),
  // approve | reject | comment
  action: text('action').notNull(),
  note: text('note'),
  actedAt: timestamp('acted_at', { withTimezone: true }).notNull().defaultNow(),
});

/** CSV bank/cash/momo statement import — not a live bank feed. */
export const bankStatementImports = pgTable('bank_statement_imports', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  financialAccountId: uuid('financial_account_id')
    .notNull()
    .references(() => financialAccounts.id),
  reconciliationId: uuid('reconciliation_id').references(
    () => accountReconciliations.id,
  ),
  fileName: text('file_name'),
  rowCount: integer('row_count').notNull().default(0),
  matchedCount: integer('matched_count').notNull().default(0),
  unmatchedCount: integer('unmatched_count').notNull().default(0),
  duplicateCount: integer('duplicate_count').notNull().default(0),
  // imported | matched | archived
  status: text('status').notNull().default('imported'),
  ...auditColumns,
});

export const bankStatementLines = pgTable('bank_statement_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  importId: uuid('import_id')
    .notNull()
    .references(() => bankStatementImports.id),
  lineDate: date('line_date').notNull(),
  description: text('description'),
  reference: text('reference'),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  externalId: text('external_id'),
  // unmatched | matched | ignored
  matchStatus: text('match_status').notNull().default('unmatched'),
  matchedJournalLineId: uuid('matched_journal_line_id').references(
    () => journalLines.id,
  ),
  isDuplicate: boolean('is_duplicate').notNull().default(false),
  ...auditColumns,
});

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    phone: text('phone'),
    email: text('email'),
    status: text('status').notNull().default('active'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('suppliers_church_code_uidx').on(table.churchId, table.code),
  ],
);

export const supplierInvoices = pgTable('supplier_invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  supplierId: uuid('supplier_id')
    .notNull()
    .references(() => suppliers.id),
  expenseId: uuid('expense_id').references(() => expenses.id),
  invoiceNumber: text('invoice_number').notNull(),
  invoiceDate: date('invoice_date').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  // open | linked | cancelled
  status: text('status').notNull().default('open'),
  attachmentMediaId: uuid('attachment_media_id'),
  ...auditColumns,
});
