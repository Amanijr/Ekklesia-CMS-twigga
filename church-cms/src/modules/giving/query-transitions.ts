import type { FinancialQueryStatus } from './constants';

const ALLOWED: Record<FinancialQueryStatus, readonly FinancialQueryStatus[]> = {
  open: ['in_review', 'resolved', 'rejected'],
  in_review: ['resolved', 'rejected', 'open'],
  resolved: ['closed'],
  rejected: ['closed'],
  closed: [],
};

export function canTransitionFinancialQuery(
  from: FinancialQueryStatus,
  to: FinancialQueryStatus,
): boolean {
  if (from === to) return false;
  return (ALLOWED[from] ?? []).includes(to);
}
