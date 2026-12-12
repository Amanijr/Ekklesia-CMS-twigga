import { FINDING_SEVERITIES, FINDING_STATUSES } from './constants';

export type FindingFilterKey = 'status' | 'severity';

/** Parse a single findings list filter from a URL query value (invalid → omitted). */
export function parseFindingFilterParam(
  key: FindingFilterKey,
  raw: string | null,
): string | undefined {
  if (!raw) return undefined;
  const allowed =
    key === 'status' ? FINDING_STATUSES : FINDING_SEVERITIES;
  if ((allowed as readonly string[]).includes(raw)) return raw;
  return undefined;
}

/** Build query string for GET /api/v1/platform/security-findings (valid filters only). */
export function buildSecurityFindingsListQuery(input: {
  status?: string;
  severity?: string;
  limit?: number;
}): string {
  const status = input.status
    ? parseFindingFilterParam('status', input.status)
    : undefined;
  const severity = input.severity
    ? parseFindingFilterParam('severity', input.severity)
    : undefined;
  const params = new URLSearchParams();
  params.set('limit', String(input.limit ?? 100));
  if (status) params.set('status', status);
  if (severity) params.set('severity', severity);
  return `?${params.toString()}`;
}

/** Remove invalid status/severity keys while preserving tab and other params. */
export function sanitizeFindingSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  const status = next.get('status');
  if (status !== null && !parseFindingFilterParam('status', status)) {
    next.delete('status');
  }
  const severity = next.get('severity');
  if (severity !== null && !parseFindingFilterParam('severity', severity)) {
    next.delete('severity');
  }
  return next;
}