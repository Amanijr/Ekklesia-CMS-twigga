import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { flattenAttendanceBreakdown } from '@/lib/attendance-demography';
import { toCsv } from './csv';
import { EXPORT_ROW_CAP } from './constants';
import { assertCanRunExport } from './policies';
import type { CreateExportBody } from './schemas';
import * as repo from './repository';

export type ExportResult = {
  filename: string;
  contentType: string;
  body: string;
  rowCount: number;
};

/** Document visitors-as-overlay for attendance CSV consumers. */
const ATTENDANCE_CSV_COMMENT =
  '# Visitors are an of-which overlay already included in men/women/children; total = men + women + children (not men+women+children+visitors).\n';

const OFFERINGS_CSV_COMMENT =
  '# person_id is never exported. attributed=true means a giver was linked in-system.\n';

const PARTNERSHIP_CSV_COMMENT =
  '# person_id is never exported for partnership contributions. Use confidential UI for identities.\n';

export async function createExport(
  ctx: Ctx,
  body: CreateExportBody,
): Promise<ExportResult> {
  assertCanRunExport(ctx, body.kind);
  const db = getDb();
  const stamp = new Date().toISOString().slice(0, 10);

  let headers: string[];
  let rows: unknown[][];
  let rowCount = 0;
  let preamble = '';
  let filenameKind: string = body.kind;

  if (body.kind === 'people') {
    const data = await repo.exportPeopleRows(db, ctx);
    headers = [
      'person_id',
      'display_name',
      'full_name',
      'preferred_locale',
      'directory_opt_in',
      'membership_status',
      'membership_type',
      'effective_from',
    ];
    rows = data.map((r) => [
      r.personId,
      r.displayName,
      r.fullName,
      r.preferredLocale,
      r.directoryOptIn,
      r.membershipStatus,
      r.membershipType,
      r.effectiveFrom,
    ]);
    rowCount = data.length;
  } else if (body.kind === 'attendance') {
    const data = await repo.exportAttendanceRows(db, ctx, body.from!, body.to!);
    headers = [
      'service_date',
      'men',
      'women',
      'children',
      'visitors',
      'total',
      'breakdown_json',
    ];
    rows = data.map((r) => {
      const demo = flattenAttendanceBreakdown(r.breakdown, r.totalCount);
      return [
        r.serviceDate,
        demo.men,
        demo.women,
        demo.children,
        demo.visitors,
        demo.total,
        JSON.stringify(r.breakdown ?? {}),
      ];
    });
    rowCount = data.length;
    preamble = ATTENDANCE_CSV_COMMENT;
  } else if (body.kind === 'finance_expenses') {
    const data = await repo.exportFinanceExpenseRows(db, ctx, body.from!, body.to!);
    headers = [
      'expense_id',
      'expense_date',
      'amount_minor',
      'currency',
      'status',
      'purpose',
      'fund_id',
      'category_id',
      'financial_account_id',
      'payment_method',
      'payment_reference',
      'journal_id',
      'organisational_unit_id',
    ];
    rows = data.map((r) => [
      r.id,
      r.expenseDate,
      r.amountMinor,
      r.currency,
      r.status,
      r.purpose,
      r.fundId,
      r.categoryId,
      r.financialAccountId,
      r.paymentMethod,
      r.paymentReference,
      r.journalId,
      r.organisationalUnitId,
    ]);
    rowCount = data.length;
  } else if (body.kind === 'finance_journals') {
    const data = await repo.exportFinanceJournalRows(db, ctx, body.from!, body.to!);
    headers = [
      'journal_id',
      'entry_number',
      'journal_date',
      'journal_status',
      'journal_memo',
      'line_id',
      'account_code',
      'account_name',
      'account_type',
      'fund_id',
      'debit_minor',
      'credit_minor',
      'currency',
      'line_memo',
    ];
    rows = data.map((r) => [
      r.journalId,
      r.entryNumber,
      r.journalDate,
      r.journalStatus,
      r.journalMemo,
      r.lineId,
      r.accountCode,
      r.accountName,
      r.accountType,
      r.fundId,
      r.debitMinor,
      r.creditMinor,
      r.currency,
      r.lineMemo,
    ]);
    rowCount = data.length;
  } else if (body.kind === 'finance_pledges') {
    const data = await repo.exportFinancePledgeRows(db, ctx, body.from!, body.to!);
    headers = [
      'pledge_id',
      'due_on',
      'amount_minor',
      'currency',
      'status',
      'fund_id',
      'person_id',
      'household_id',
      'created_at',
    ];
    rows = data.map((r) => [
      r.id,
      r.dueOn,
      r.amountMinor,
      r.currency,
      r.status,
      r.fundId,
      r.personId,
      r.householdId,
      r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
    ]);
    rowCount = data.length;
  } else if (body.kind === 'finance_trial_balance') {
    const data = await repo.exportFinanceTrialBalanceRows(
      db,
      ctx,
      body.from!,
      body.to!,
    );
    headers = [
      'account_code',
      'account_name',
      'account_type',
      'currency',
      'debit_minor',
      'credit_minor',
    ];
    rows = data.map((r) => [
      r.accountCode,
      r.accountName,
      r.accountType,
      r.currency,
      r.debitMinor,
      r.creditMinor,
    ]);
    rowCount = data.length;
  } else if (body.kind === 'finance_partnership_contributions') {
    const data = await repo.exportFinancePartnershipContributionRows(
      db,
      ctx,
      body.from!,
      body.to!,
    );
    headers = [
      'contribution_id',
      'partnership_id',
      'organisational_unit_id',
      'paid_on',
      'amount_minor',
      'currency',
      'status',
      'payment_method',
      'journal_id',
      'due_item_id',
      'source',
    ];
    rows = data.map((r) => [
      r.id,
      r.partnershipId,
      r.organisationalUnitId,
      r.paidOn,
      r.amountMinor,
      r.currency,
      r.status,
      r.paymentMethod,
      r.journalId,
      r.dueItemId,
      r.source,
    ]);
    rowCount = data.length;
    preamble = PARTNERSHIP_CSV_COMMENT;
  } else if (body.kind === 'finance_giving_queries') {
    const data = await repo.exportFinanceGivingQueryRows(
      db,
      ctx,
      body.from!,
      body.to!,
    );
    headers = [
      'query_id',
      'person_id',
      'category',
      'subject_type',
      'subject_id',
      'status',
      'created_at',
      'resolved_at',
    ];
    rows = data.map((r) => [
      r.id,
      r.personId,
      r.category,
      r.subjectType,
      r.subjectId,
      r.status,
      r.createdAt?.toISOString?.() ?? r.createdAt,
      r.resolvedAt?.toISOString?.() ?? r.resolvedAt,
    ]);
    rowCount = data.length;
  } else {
    // finance = offerings (legacy kind name)
    filenameKind = 'finance_offerings';
    const data = await repo.exportFinanceOfferingRows(db, ctx, body.from!, body.to!);
    headers = [
      'offering_id',
      'service_date',
      'amount_minor',
      'currency',
      'status',
      'fund_id',
      'category_id',
      'financial_account_id',
      'payment_method',
      'reference',
      'journal_id',
      'attributed',
    ];
    rows = data.map((r) => [
      r.id,
      r.serviceDate,
      r.amountMinor,
      r.currency,
      r.status,
      r.fundId,
      r.categoryId,
      r.financialAccountId,
      r.paymentMethod,
      r.reference,
      r.journalId,
      Boolean(r.personId),
    ]);
    rowCount = data.length;
    preamble = OFFERINGS_CSV_COMMENT;
  }

  const csv = `${preamble}${toCsv(headers, rows)}`;
  const filename = `${filenameKind}-export-${stamp}.csv`;

  await writeAudit(db, ctx, {
    action: 'exports.created',
    entityType: 'export',
    metadata: {
      kind: body.kind,
      format: body.format ?? 'csv',
      from: body.from ?? null,
      to: body.to ?? null,
      rowCount,
      capped: rowCount >= EXPORT_ROW_CAP,
      // no row payloads
    },
  });

  return {
    filename,
    contentType: 'text/csv; charset=utf-8',
    body: csv,
    rowCount,
  };
}
