/** Statuses that cannot authorize tenant entry or a new support session. */
export const SUPPORT_CASE_CLOSED_STATUSES = new Set(['closed', 'resolved']);

export type SupportCaseForTenant = {
  churchId?: string | null;
  status?: string | null;
};

export type SupportCaseTenantDecision =
  | { ok: true }
  | { ok: false; reason: 'not_found' | 'not_usable' };

/**
 * Bind a support case to one church for tenant access.
 * Missing cases and cases for another church both fail as not_found
 * so callers do not learn whether a foreign case exists.
 */
export function evaluateSupportCaseForTenant(
  caseRow: SupportCaseForTenant | null | undefined,
  churchId: string,
): SupportCaseTenantDecision {
  if (!caseRow) return { ok: false, reason: 'not_found' };
  if (!churchId || String(caseRow.churchId ?? '') !== churchId) {
    return { ok: false, reason: 'not_found' };
  }
  const status = String(caseRow.status ?? '');
  if (SUPPORT_CASE_CLOSED_STATUSES.has(status)) {
    return { ok: false, reason: 'not_usable' };
  }
  return { ok: true };
}
