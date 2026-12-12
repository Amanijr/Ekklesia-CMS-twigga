/** Matches `listSupportCasesQuerySchema` status enum. */
export const SUPPORT_CASE_STATUSES = [
  'open',
  'in_progress',
  'waiting',
  'resolved',
  'closed',
] as const;

export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

export function parseSupportCaseStatusParam(
  raw: string | null,
): SupportCaseStatus | undefined {
  if (!raw) return undefined;
  if ((SUPPORT_CASE_STATUSES as readonly string[]).includes(raw)) {
    return raw as SupportCaseStatus;
  }
  return undefined;
}

/** Build query string for GET /api/v1/platform/support/cases (valid status only). */
export function buildSupportCasesListQuery(input: {
  status?: string;
  limit?: number;
}): string {
  const status = input.status
    ? parseSupportCaseStatusParam(input.status)
    : undefined;
  const params = new URLSearchParams();
  params.set('limit', String(input.limit ?? 50));
  if (status) params.set('status', status);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Remove invalid `status` while preserving tab and other query params. */
export function sanitizeSupportCaseSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  const status = next.get('status');
  if (status !== null && !parseSupportCaseStatusParam(status)) {
    next.delete('status');
  }
  return next;
}