export const EXPORT_KINDS = [
  'people',
  'attendance',
  'finance',
  'finance_expenses',
  'finance_journals',
  'finance_pledges',
  'finance_trial_balance',
  'finance_partnership_contributions',
  'finance_giving_queries',
] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** Kinds that require a from/to date range. */
export const EXPORT_KINDS_REQUIRING_RANGE = [
  'attendance',
  'finance',
  'finance_expenses',
  'finance_journals',
  'finance_pledges',
  'finance_trial_balance',
  'finance_partnership_contributions',
  'finance_giving_queries',
] as const satisfies readonly ExportKind[];

export const EXPORT_FORMATS = ['csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_ROW_CAP = 5000;
