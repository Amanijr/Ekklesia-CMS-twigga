'use client';

import { useCallback, useMemo, useState } from 'react';
import { useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Metric,
  PageHeader,
  Panel,
  Skeleton,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/app/_ekklesia/ui';
import {
  GROWTH_REPORTING_WINDOWS,
  latestSnapshotDate,
  parseGrowthReportingWindow,
  snapshotWindowDelta,
  sortSnapshotPoints,
  sparklineGeometry,
  type SnapshotPoint,
} from '@/modules/platform-ops/growth-series';
import { humanizePlatformError, platformApi } from '../platform-api';

type Growth = {
  days: number;
  live: {
    churchesTotal: number;
    peopleTotal: number;
    membershipsActive: number;
    attendanceCheckins7d: number;
    messagesSent7d: number;
  };
  series: Record<string, SnapshotPoint[]>;
};

const HISTORICAL_SERIES = [
  {
    key: 'churches_total',
    title: 'Total churches',
    stroke: 'var(--sky-ink, #3d5a80)',
  },
  {
    key: 'people_total',
    title: 'Total people',
    stroke: 'var(--lavender-ink, #5c4d7a)',
  },
  {
    key: 'memberships_active',
    title: 'Active memberships',
    stroke: 'var(--sage-ink, #3d5c4a)',
  },
] as const;

function formatDelta(n: number): string {
  if (n > 0) return `+${n}`;
  return String(n);
}

function SnapshotSparkline({
  points,
  stroke,
  label,
}: {
  points: SnapshotPoint[];
  stroke: string;
  label: string;
}) {
  const width = 280;
  const height = 72;
  const geo = sparklineGeometry(points, { width, height, padding: 8 });
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className="h-20 w-full max-w-sm text-[color:var(--border)]"
    >
      <rect
        x="0.5"
        y="0.5"
        width={width - 1}
        height={height - 1}
        rx="10"
        fill="var(--surface-muted, transparent)"
        stroke="currentColor"
      />
      {geo.polyline ? (
        <path
          d={geo.polyline}
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {geo.dots.map((d) => (
        <circle
          key={d.date}
          cx={d.x}
          cy={d.y}
          r={geo.dots.length === 1 ? 4 : 3}
          fill={stroke}
        >
          <title>
            {d.date}: {d.value}
          </title>
        </circle>
      ))}
    </svg>
  );
}

function HistoricalSeriesPanel({
  title,
  points,
  stroke,
}: {
  title: string;
  points: SnapshotPoint[];
  stroke: string;
}) {
  const ordered = sortSnapshotPoints(points);
  const delta = snapshotWindowDelta(ordered);
  const last = ordered[ordered.length - 1];
  return (
    <Panel
      title={title}
      subtitle={
        points.length === 0
          ? 'No snapshots in this window'
          : `${ordered.length} snapshot${ordered.length === 1 ? '' : 's'}`
      }
      flush
    >
      {ordered.length === 0 ? (
        <EmptyState
          icon="chart"
          tone="neutral"
          title="No points in this window"
          description="This series is independent of the others. Write a snapshot or widen the reporting window."
        />
      ) : (
        <div className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SnapshotSparkline
              points={ordered}
              stroke={stroke}
              label={`${title} trend from recorded snapshots`}
            />
            <div className="text-right">
              <p className="text-2xl font-semibold tabular-nums text-foreground">
                {last?.value}
              </p>
              <p className="text-xs text-muted-foreground">
                Last recorded · {last?.date} UTC
              </p>
              {delta ? (
                <p className="mt-1 text-xs font-medium tabular-nums text-muted-foreground">
                  {formatDelta(delta.change)} from {delta.firstDate} to{' '}
                  {delta.lastDate}
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">
                  Single recorded point — no trend yet
                </p>
              )}
            </div>
          </div>
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>UTC date</TH>
                  <TH>Value</TH>
                </TR>
              </THead>
              <TBody>
                {ordered.map((row) => (
                  <TR key={row.date}>
                    <TD className="tabular-nums">{row.date}</TD>
                    <TD className="tabular-nums">{row.value}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </div>
      )}
    </Panel>
  );
}

export function GrowthClient() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Growth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const windowDays = parseGrowthReportingWindow(days);
      const res = await platformApi<Growth>(
        `/api/v1/platform/growth?days=${windowDays}`,
      );
      setData(res);
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useLoadEffect(load);

  async function snapshot() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await platformApi<{
        snapshotDate: string;
        values: Record<string, number>;
      }>('/api/v1/platform/metrics/snapshot', { method: 'POST' });
      setSuccess(
        `Snapshot written for ${result.snapshotDate} (UTC). Writing again today updates that day’s values.`,
      );
      await load();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  const churches = useMemo(
    () => data?.series.churches_total ?? [],
    [data],
  );
  const people = useMemo(() => data?.series.people_total ?? [], [data]);
  const memberships = useMemo(
    () => data?.series.memberships_active ?? [],
    [data],
  );
  const latestDate = useMemo(
    () =>
      data
        ? latestSnapshotDate({
            churches_total: churches,
            people_total: people,
            memberships_active: memberships,
          })
        : null,
    [churches, data, memberships, people],
  );
  const noSnapshotsInWindow =
    !loading &&
    churches.length === 0 &&
    people.length === 0 &&
    memberships.length === 0;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        title="Platform growth"
        lede="Live adoption totals and recorded daily snapshots. Trends use only dates that were written — missing days are omitted, not filled."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Window
              <select
                className="rounded-control border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground"
                value={days}
                onChange={(e) =>
                  setDays(parseGrowthReportingWindow(Number(e.target.value)))
                }
              >
                {GROWTH_REPORTING_WINDOWS.map((n) => (
                  <option key={n} value={n}>
                    {n} days
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void load()}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-card border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="rounded-card border border-[color:var(--sage-soft)] bg-[color:var(--sage-soft)] px-4 py-3 text-sm text-[color:var(--sage-ink)]"
        >
          {success}
        </div>
      ) : null}

      <Panel
        title="Daily snapshot"
        subtitle="UTC calendar date. One point per metric per day."
      >
        <div className="flex flex-col gap-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Latest snapshot in window</dt>
              <dd className="mt-1 font-medium tabular-nums text-foreground">
                {latestDate ? `${latestDate} UTC` : 'None in this window'}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Date convention</dt>
              <dd className="mt-1 text-foreground">
                Snapshot dates are UTC. Writing another snapshot on the same UTC
                day updates that day’s churches, people, and active membership
                values.
              </dd>
            </div>
          </dl>
          <div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void snapshot()}
            >
              Write today&apos;s snapshot
            </Button>
          </div>
        </div>
      </Panel>

      <section aria-labelledby="growth-metrics">
        <h2 id="growth-metrics" className="sr-only">
          Live totals
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {loading || !data ? (
            <>
              <Skeleton className="h-28 rounded-card" />
              <Skeleton className="h-28 rounded-card" />
              <Skeleton className="h-28 rounded-card" />
              <Skeleton className="h-28 rounded-card" />
              <Skeleton className="h-28 rounded-card" />
            </>
          ) : (
            <>
              <Metric
                label="Churches"
                value={data.live.churchesTotal}
                icon="church"
                tone="sky"
              />
              <Metric
                label="People"
                value={data.live.peopleTotal}
                icon="users"
                tone="lavender"
              />
              <Metric
                label="Active memberships"
                value={data.live.membershipsActive}
                icon="users"
                tone="sage"
              />
              <Metric
                label="Check-ins (7d)"
                value={data.live.attendanceCheckins7d}
                icon="chart"
                tone="peach"
              />
              <Metric
                label="Messages (7d)"
                value={data.live.messagesSent7d}
                icon="chat"
                tone="gold"
              />
            </>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="historical-growth">
        <div>
          <h2
            id="historical-growth"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Historical snapshots
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Shared {days}-day window. Charts plot recorded observations only;
            gaps are not filled with zeros.
          </p>
        </div>

        {loading ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-64 rounded-card" />
            <Skeleton className="h-64 rounded-card" />
            <Skeleton className="h-64 rounded-card" />
          </div>
        ) : noSnapshotsInWindow ? (
          <EmptyState
            icon="chart"
            tone="sky"
            title="No snapshots in this window"
            description="Write today’s UTC snapshot to start church, people, and membership series. Historical trends appear only after at least one snapshot is stored."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {HISTORICAL_SERIES.map((series) => (
              <HistoricalSeriesPanel
                key={series.key}
                title={series.title}
                stroke={series.stroke}
                points={
                  series.key === 'churches_total'
                    ? churches
                    : series.key === 'people_total'
                      ? people
                      : memberships
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}