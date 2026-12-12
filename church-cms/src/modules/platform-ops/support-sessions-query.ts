import { parseSupportCaseStatusParam } from './support-cases-query';

/** Matches `listSupportSessionsQuerySchema` status enum. */
export const SUPPORT_SESSION_STATUSES = [
  'active',
  'expired',
  'revoked',
] as const;

export type SupportSessionStatus = (typeof SUPPORT_SESSION_STATUSES)[number];

export function supportWorkspaceTab(
  searchParams: URLSearchParams,
): 'cases' | 'sessions' {
  return searchParams.get('tab') === 'sessions' ? 'sessions' : 'cases';
}

export function parseSupportSessionStatusParam(
  raw: string | null,
): SupportSessionStatus | undefined {
  if (!raw) return undefined;
  if ((SUPPORT_SESSION_STATUSES as readonly string[]).includes(raw)) {
    return raw as SupportSessionStatus;
  }
  return undefined;
}

/** Aligns with `countActiveSupportSessionsTwigga` — active and not past expiresAt. */
export function isUnexpiredActiveSupportSession(
  fields: Record<string, unknown>,
  nowMs = Date.now(),
): boolean {
  return (
    !fields.deletedAt &&
    String(fields.status) === 'active' &&
    new Date(String(fields.expiresAt)).getTime() > nowMs
  );
}

/** Build query string for GET /api/v1/platform/support/sessions. */
export function buildSupportSessionsListQuery(input: {
  status?: string;
  limit?: number;
}): string {
  const status = input.status
    ? parseSupportSessionStatusParam(input.status)
    : undefined;
  const params = new URLSearchParams();
  params.set('limit', String(input.limit ?? 50));
  if (status) params.set('status', status);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Validate `status` for the current tab (cases vs sessions). */
export function sanitizeSupportWorkspaceSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  const status = next.get('status');
  if (status === null) return next;

  const tab = supportWorkspaceTab(next);
  const valid =
    tab === 'sessions'
      ? parseSupportSessionStatusParam(status)
      : parseSupportCaseStatusParam(status);

  if (!valid) {
    next.delete('status');
  }
  return next;
}

export function activeSupportSessionsHref(): string {
  const params = new URLSearchParams({
    tab: 'sessions',
    status: 'active',
  });
  return `/platform/support?${params.toString()}`;
}