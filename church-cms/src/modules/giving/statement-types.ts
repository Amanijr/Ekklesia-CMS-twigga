export const STATEMENT_LINE_KINDS = [
  'tithe',
  'offering',
  'other_gift',
  'partnership',
  'project_contribution',
] as const;
export type StatementLineKind = (typeof STATEMENT_LINE_KINDS)[number];

export type StatementLine = {
  date: string;
  kind: StatementLineKind;
  label: string;
  amountMinor: number;
  currency: string;
  sourceType: 'offering' | 'partnership_contribution' | 'project_contribution';
  sourceId: string;
};

export type StatementCurrencyTotal = {
  currency: string;
  totalMinor: number;
  count: number;
};

export type StatementSnapshot = {
  periodFrom: string;
  periodTo: string;
  memberDisplayName: string;
  memberCode: string | null;
  churchName: string;
  lines: StatementLine[];
  totals: StatementCurrencyTotal[];
  generatedAt: string;
};
