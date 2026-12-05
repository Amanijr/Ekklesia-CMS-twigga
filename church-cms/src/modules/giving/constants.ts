export const FINANCIAL_QUERY_CATEGORIES = [
  'missing_tithe',
  'incorrect_amount',
  'incorrect_date',
  'incorrect_payment_method',
  'missing_receipt',
  'incorrect_partnership_payment',
  'partnership_commitment_discrepancy',
  'incorrect_statement',
  'other',
] as const;
export type FinancialQueryCategory = (typeof FINANCIAL_QUERY_CATEGORIES)[number];

export const FINANCIAL_QUERY_STATUSES = [
  'open',
  'in_review',
  'resolved',
  'rejected',
  'closed',
] as const;
export type FinancialQueryStatus = (typeof FINANCIAL_QUERY_STATUSES)[number];
