import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb, type Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { parseCsv } from '@/modules/imports/csv';
import {
  accountReconciliations,
  bankStatementImports,
  bankStatementLines,
} from './db-schema';
import { assertCanWriteReconciliations } from './policies';
import * as repo from './repository';

function pick(
  row: Record<string, string>,
  keys: string[],
): string | undefined {
  const lower = Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, ''), v]),
  );
  for (const key of keys) {
    const v = lower[key.toLowerCase().replace(/\s+/g, '')];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return undefined;
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  // Support both major units (1500.50) and already-minor integers
  if (cleaned.includes('.')) return Math.round(n * 100);
  return Math.trunc(n);
}

function normalizeDate(raw: string): string | null {
  const t = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const d = m[1]!.padStart(2, '0');
    const mo = m[2]!.padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  return null;
}

export type ImportBankStatementBody = {
  financialAccountId: string;
  csvText: string;
  fileName?: string;
  reconciliationId?: string;
  currency?: 'TZS' | 'USD' | 'EUR';
};

/** Import CSV bank/cash/momo lines and attempt amount+date matches. Not a live feed. */
export async function importBankStatementCsv(
  ctx: Ctx,
  body: ImportBankStatementBody,
) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const fa = await repo.getFinancialAccount(db, ctx, body.financialAccountId);
  if (!fa) throw notFound();

  if (body.reconciliationId) {
    const recon = await repo.getAccountReconciliation(db, ctx, body.reconciliationId);
    if (!recon) throw notFound();
    if (recon.financialAccountId !== body.financialAccountId) {
      throw validationFailed([
        {
          field: 'reconciliationId',
          code: 'invalid',
          message: 'reconciliationId must belong to the same financial account',
        },
      ]);
    }
  }

  const rows = parseCsv(body.csvText);
  if (rows.length === 0) {
    throw validationFailed([
      {
        field: 'csvText',
        code: 'empty',
        message: 'CSV must include a header row and at least one data row',
      },
    ]);
  }

  const importId = newId();
  await db.insert(bankStatementImports).values({
    id: importId,
    churchId: ctx.churchId,
    financialAccountId: body.financialAccountId,
    reconciliationId: body.reconciliationId,
    fileName: body.fileName,
    rowCount: rows.length,
    status: 'imported',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });

  const seenKeys = new Set<string>();
  let matchedCount = 0;
  let duplicateCount = 0;
  let unmatchedCount = 0;
  const currency = body.currency ?? (fa.currency as 'TZS') ?? 'TZS';

  for (const row of rows) {
    const dateRaw = pick(row, ['date', 'transactiondate', 'valuedate', 'posted']);
    const amountRaw = pick(row, ['amount', 'amountminor', 'value', 'credit', 'debit']);
    const description = pick(row, ['description', 'narration', 'details', 'memo']) ?? null;
    const reference = pick(row, ['reference', 'ref', 'cheque', 'transactionid']) ?? null;
    const externalId = pick(row, ['id', 'externalid', 'txid']) ?? null;

    if (!dateRaw || !amountRaw) continue;
    const lineDate = normalizeDate(dateRaw);
    let amountMinor = parseAmountMinor(amountRaw);
    // If separate debit/credit columns used amount from credit/debit keys
    if (amountMinor === null) continue;
    const debitRaw = pick(row, ['debit', 'withdrawal']);
    const creditRaw = pick(row, ['credit', 'deposit']);
    if (debitRaw && !pick(row, ['amount'])) {
      const d = parseAmountMinor(debitRaw);
      if (d != null) amountMinor = -Math.abs(d);
    } else if (creditRaw && !pick(row, ['amount'])) {
      const c = parseAmountMinor(creditRaw);
      if (c != null) amountMinor = Math.abs(c);
    }
    if (!lineDate || amountMinor === null) continue;

    const dupKey =
      externalId ??
      `${lineDate}|${amountMinor}|${reference ?? ''}|${description ?? ''}`;
    const isDuplicate = seenKeys.has(dupKey);
    seenKeys.add(dupKey);
    if (isDuplicate) duplicateCount += 1;

    const match = isDuplicate
      ? null
      : await findMatchingJournalLine(db, ctx, fa.ledgerAccountId, {
          lineDate,
          amountMinor,
        });

    const lineId = newId();
    await db.insert(bankStatementLines).values({
      id: lineId,
      importId,
      lineDate,
      description,
      reference,
      amountMinor,
      currency,
      externalId,
      matchStatus: match ? 'matched' : 'unmatched',
      matchedJournalLineId: match,
      isDuplicate,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
    if (match) matchedCount += 1;
    else if (!isDuplicate) unmatchedCount += 1;
  }

  await db
    .update(bankStatementImports)
    .set({
      matchedCount,
      unmatchedCount,
      duplicateCount,
      status: 'matched',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(bankStatementImports.id, importId));

  await writeAudit(db, ctx, {
    action: 'finance.bank_statement.imported',
    entityType: 'bank_statement_import',
    entityId: importId,
    metadata: {
      rowCount: rows.length,
      matchedCount,
      unmatchedCount,
      duplicateCount,
      liveBankFeed: false,
    },
  });

  return getBankStatementImport(ctx, importId);
}

async function findMatchingJournalLine(
  db: Db,
  ctx: Ctx,
  ledgerAccountId: string,
  opts: { lineDate: string; amountMinor: number },
): Promise<string | null> {
  const abs = Math.abs(opts.amountMinor);
  const result = await db.execute(sql`
    SELECT jl.id
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND jl.account_id = ${ledgerAccountId}::uuid
      AND j.journal_date = ${opts.lineDate}
      AND (
        (jl.debit_minor = ${abs} AND jl.credit_minor = 0)
        OR (jl.credit_minor = ${abs} AND jl.debit_minor = 0)
      )
      AND NOT EXISTS (
        SELECT 1 FROM bank_statement_lines b
        WHERE b.matched_journal_line_id = jl.id AND b.deleted_at IS NULL
      )
    ORDER BY jl.id
    LIMIT 1
  `);
  const rows =
    result && typeof result === 'object' && 'rows' in result
      ? ((result as unknown as { rows: Array<{ id?: unknown }> }).rows ?? [])
      : Array.isArray(result)
        ? (result as Array<{ id?: unknown }>)
        : [];
  const id = rows[0]?.id;
  return typeof id === 'string' ? id : null;
}

export async function getBankStatementImport(ctx: Ctx, id: string) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const [imp] = await db
    .select()
    .from(bankStatementImports)
    .where(
      and(
        eq(bankStatementImports.id, id),
        eq(bankStatementImports.churchId, ctx.churchId),
        isNull(bankStatementImports.deletedAt),
      ),
    )
    .limit(1);
  if (!imp) throw notFound();
  const lines = await db
    .select()
    .from(bankStatementLines)
    .where(
      and(
        eq(bankStatementLines.importId, id),
        isNull(bankStatementLines.deletedAt),
      ),
    );
  return {
    id: imp.id,
    financialAccountId: imp.financialAccountId,
    reconciliationId: imp.reconciliationId,
    fileName: imp.fileName,
    rowCount: imp.rowCount,
    matchedCount: imp.matchedCount,
    unmatchedCount: imp.unmatchedCount,
    duplicateCount: imp.duplicateCount,
    status: imp.status,
    liveBankFeed: false as const,
    lines: lines.map((l) => ({
      id: l.id,
      lineDate: l.lineDate,
      description: l.description,
      reference: l.reference,
      amountMinor: l.amountMinor,
      currency: l.currency,
      matchStatus: l.matchStatus,
      matchedJournalLineId: l.matchedJournalLineId,
      isDuplicate: l.isDuplicate,
    })),
  };
}

export async function approveAccountReconciliation(
  ctx: Ctx,
  reconciliationId: string,
) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, reconciliationId);
  if (!row) throw notFound();
  if (row.status !== 'completed') {
    throw conflict('Only completed reconciliations can be approved.');
  }
  if (row.approvedAt) {
    throw conflict('Reconciliation is already approved.');
  }
  if (row.completedBy && row.completedBy === ctx.actor.userAccountId) {
    throw conflict('Completer cannot also approve the reconciliation (SoD).');
  }
  await db
    .update(accountReconciliations)
    .set({
      approvedAt: new Date(),
      approvedByUserId: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(accountReconciliations.id, reconciliationId),
        eq(accountReconciliations.churchId, ctx.churchId),
      ),
    );
  await writeAudit(db, ctx, {
    action: 'finance.reconciliation.approved',
    entityType: 'account_reconciliation',
    entityId: reconciliationId,
  });
  return repo.getAccountReconciliation(db, ctx, reconciliationId);
}
