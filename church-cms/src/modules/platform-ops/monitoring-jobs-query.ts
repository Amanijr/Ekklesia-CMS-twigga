/** Matches `monitoringJobsQuerySchema` status enum. */
export const MONITORING_JOB_STATUSES = [
  'queued',
  'sending',
  'completed',
  'failed',
  'cancelled',
] as const;

export type MonitoringJobStatus = (typeof MONITORING_JOB_STATUSES)[number];

export function parseMonitoringJobStatusParam(
  raw: string | null,
): MonitoringJobStatus | undefined {
  if (!raw) return undefined;
  if ((MONITORING_JOB_STATUSES as readonly string[]).includes(raw)) {
    return raw as MonitoringJobStatus;
  }
  return undefined;
}

/** Build query string for GET /api/v1/platform/monitoring/jobs. */
export function buildMonitoringJobsListQuery(input: {
  status?: string;
  limit?: number;
}): string {
  const status = input.status
    ? parseMonitoringJobStatusParam(input.status)
    : undefined;
  const params = new URLSearchParams();
  params.set('limit', String(input.limit ?? 50));
  if (status) params.set('status', status);
  return `?${params.toString()}`;
}

/** Remove invalid job `status` while preserving `tab` and other params. */
export function sanitizeMonitoringJobSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const next = new URLSearchParams(searchParams.toString());
  const status = next.get('status');
  if (status !== null && !parseMonitoringJobStatusParam(status)) {
    next.delete('status');
  }
  return next;
}

/** Deep link to the monitoring Jobs tab filtered to failed message jobs. */
export function monitoringFailedMessageJobsHref(): string {
  const params = new URLSearchParams({
    tab: 'jobs',
    status: 'failed',
  });
  return `/platform/monitoring?${params.toString()}`;
}