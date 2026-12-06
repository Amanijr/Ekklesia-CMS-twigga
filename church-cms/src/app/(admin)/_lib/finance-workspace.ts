/**
 * Finance workspace — a finance-only admin experience.
 *
 * A signed-in admin is in the finance workspace when they hold at least one
 * finance permission AND nothing outside the finance + member-portal baseline
 * below (permission-based, never role-name based — AGENTS.md §3).
 *
 * UI scoping only: the API remains the real enforcement point.
 */

/** Permissions whose presence marks the user as a finance operator. */
const FINANCE_CORE_PERMISSIONS: ReadonlySet<string> = new Set([
  'funds:read',
  'funds:write',
  'accounts:read',
  'accounts:write',
  'periods:write',
  'offerings:read',
  'offerings:write',
  'offerings:verify',
  'pledges:write',
  'journals:read',
  'journals:draft',
  'journals:post',
  'journals:reverse',
  'disbursements:request',
  'disbursements:pay',
  'disbursements:approve',
  'budgets:read',
  'budgets:write',
  'budgets:approve',
  'transfers:write',
  'reconciliations:write',
  'finance_reports:read',
]);

/**
 * Everything a finance user may hold without leaving the workspace:
 * Finance Officer + Chief Financial Steward templates + the member-portal role.
 * Kept in sync with `role-bootstrap.ts` by `finance-workspace.test.ts`.
 */
const FINANCE_WORKSPACE_PERMISSIONS: ReadonlySet<string> = new Set([
  ...FINANCE_CORE_PERMISSIONS,
  // Finance Officer / Steward extras
  'pledges:read',
  'pledges:follow_up',
  'church:read',
  'people:read',
  'people:read_restricted',
  'audit:read',
  'projects:read',
  'projects:write',
  'partnerships:confidential_read',
  'partnerships:write',
  'partnerships:approve',
  'partnerships:payment_record',
  'partnerships:payment_verify',
  'partnerships:aggregate_read',
  // Member-portal role (a finance officer is usually also a member)
  'preferences:self',
  'directory:read',
  'units:read',
  'participations:request',
  'events:read',
  'events:register',
  'attendance:read',
  'attendance:check_in_self',
  'attendance:absence_notice',
  'attendance:correct_request',
  'projects:interest',
  'media:upload',
]);

/** Where a finance-workspace user lands and is redirected to. */
export const FINANCE_WORKSPACE_HOME = '/admin/finance';

/** Admin route prefixes available inside the finance workspace. */
const FINANCE_WORKSPACE_ROUTES = [
  '/admin/finance',
  '/admin/approvals',
  '/admin/reports',
  '/admin/audit',
] as const;

export function isFinanceWorkspace(permissions: Iterable<string>): boolean {
  let hasFinance = false;
  for (const code of permissions) {
    if (!FINANCE_WORKSPACE_PERMISSIONS.has(code)) return false;
    if (FINANCE_CORE_PERMISSIONS.has(code)) hasFinance = true;
  }
  return hasFinance;
}

export function isFinanceWorkspaceRoute(pathname: string): boolean {
  const path = pathname.split(/[?#]/)[0] ?? '';
  return FINANCE_WORKSPACE_ROUTES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}
