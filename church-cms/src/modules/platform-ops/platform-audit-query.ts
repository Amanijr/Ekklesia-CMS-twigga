import { z } from 'zod';

const auditOutcomeSchema = z.enum(['success', 'failure', 'denied']);
const auditDatetimeSchema = z.string().datetime();

/** Rolling window start — matches `daysAgo` in `analytics-service.ts`. */
export function rollingAuditWindowStartIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export function parseAuditOutcomeParam(
  raw: string | null,
): z.infer<typeof auditOutcomeSchema> | undefined {
  if (!raw) return undefined;
  const parsed = auditOutcomeSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

export function parseAuditDatetimeParam(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const parsed = auditDatetimeSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/** Build query string for GET /api/v1/platform/audit-events (validated filters only). */
export function buildPlatformAuditEventsQuery(input: {
  scope?: 'platform' | 'tenant';
  outcome?: string;
  from?: string;
  to?: string;
  q?: string;
  action?: string;
  entityType?: string;
  churchId?: string;
  limit?: number;
}): string {
  const params = new URLSearchParams();
  params.set('scope', input.scope ?? 'platform');
  params.set('limit', String(input.limit ?? 100));

  const outcome = input.outcome
    ? parseAuditOutcomeParam(input.outcome)
    : undefined;
  if (outcome) params.set('outcome', outcome);

  const from = input.from ? parseAuditDatetimeParam(input.from) : undefined;
  const to = input.to ? parseAuditDatetimeParam(input.to) : undefined;
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  if (input.q?.trim()) params.set('q', input.q.trim());
  if (input.action?.trim()) params.set('action', input.action.trim());
  if (input.entityType?.trim()) params.set('entityType', input.entityType.trim());
  if (input.churchId) params.set('churchId', input.churchId);

  return params.toString();
}

/** Remove invalid audit filter keys; preserve scope, tab, and free-text params. */
export function sanitizePlatformAuditSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  const outcome = next.get('outcome');
  if (outcome !== null && !parseAuditOutcomeParam(outcome)) {
    next.delete('outcome');
  }
  const from = next.get('from');
  if (from !== null && !parseAuditDatetimeParam(from)) {
    next.delete('from');
  }
  const to = next.get('to');
  if (to !== null && !parseAuditDatetimeParam(to)) {
    next.delete('to');
  }
  return next;
}

/** Deep link from analytics Auth fails (7d) — platform scope, rolling 7-day window. */
export function analyticsAuthFailuresAuditHref(days = 7): string {
  const params = new URLSearchParams({
    outcome: 'failure',
    from: rollingAuditWindowStartIso(days),
    to: new Date().toISOString(),
  });
  return `/platform/audit?${params.toString()}`;
}