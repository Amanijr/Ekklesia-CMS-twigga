/** Pure due-item status from expected vs verified applied amounts. */
export function dueItemStatusFromApplied(
  expectedMinor: number,
  appliedMinor: number,
): 'open' | 'partial' | 'paid' {
  if (appliedMinor <= 0) return 'open';
  if (appliedMinor >= expectedMinor) return 'paid';
  return 'partial';
}
