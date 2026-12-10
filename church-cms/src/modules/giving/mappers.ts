import type { StatementSnapshot } from './statement-types';

type NoteRow = {
  id: string;
  serviceDate: string;
  serviceLabel: string | null;
  amountMinor: number;
  currency: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};
type QueryRow = {
  id: string;
  personId: string;
  category: string;
  subjectType: string | null;
  subjectId: string | null;
  message: string;
  status: string;
  resolutionNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
};
type StatementRow = {
  id: string;
  periodFrom: string;
  periodTo: string;
  lineCount: number;
  snapshot: unknown;
  generatedAt: Date;
};

/** Member-facing DTO — never includes finance/ledger fields. */
export function toPrivateOfferingNoteResponse(row: NoteRow) {
  return {
    id: row.id,
    serviceDate: row.serviceDate,
    serviceLabel: row.serviceLabel,
    amountMinor: row.amountMinor,
    currency: row.currency,
    note: row.note,
    /** Explicit marker so clients never confuse with official gifts. */
    kind: 'private_personal_record' as const,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toFinancialQueryResponse(row: QueryRow) {
  return {
    id: row.id,
    category: row.category,
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    message: row.message,
    status: row.status,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Finance queue DTO — includes member identity for authorised officers only. */
export function toFinanceFinancialQueryResponse(
  row: QueryRow,
  personDisplayName: string,
) {
  return {
    ...toFinancialQueryResponse(row),
    personId: row.personId,
    personDisplayName,
  };
}

export function toGivingStatementSummary(row: StatementRow) {
  const snapshot = row.snapshot as StatementSnapshot;
  return {
    id: row.id,
    periodFrom: row.periodFrom,
    periodTo: row.periodTo,
    lineCount: row.lineCount,
    totals: snapshot.totals ?? [],
    generatedAt: row.generatedAt.toISOString(),
  };
}

export function toGivingStatementDetail(row: StatementRow) {
  const snapshot = row.snapshot as StatementSnapshot;
  return {
    ...toGivingStatementSummary(row),
    memberDisplayName: snapshot.memberDisplayName,
    memberCode: snapshot.memberCode,
    churchName: snapshot.churchName,
    lines: snapshot.lines ?? [],
  };
}
