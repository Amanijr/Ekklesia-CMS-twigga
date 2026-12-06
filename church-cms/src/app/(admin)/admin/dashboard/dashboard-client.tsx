'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import {
  apiFetch,
  ApiError,
  useSession,
  useLoadEffect,
} from '@/app/_ekklesia/session';
import {
  buttonClassName,
  EmptyState,
  Metric,
  Panel,
  Skeleton,
  StatusPill,
  useIsClient,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type {
  ApprovalRequest,
  EventRow,
  ListEnvelope,
  ListMeta,
  Membership,
  OrganisationalUnit,
  Offering,
  Person,
} from '../../_lib/api-types';
import { demographicFromDay } from '../../_lib/attendance-demography';
import { formatCount, formatDate, formatDateTime, formatMoney, titleCase } from '../../_lib/format';
import { asList } from '../../_lib/list';

interface DashboardCounts {
  people: number | null;
  members: number | null;
  /** More active members exist than the page we counted. */
  membersMore: boolean;
  ministries: number | null;
  pendingApprovals: number | null;
  offeringsTotalMinor: number | null;
  offeringsCurrency: string;
  upcomingEvents: number | null;
}

const EMPTY_COUNTS: DashboardCounts = {
  people: null,
  members: null,
  membersMore: false,
  ministries: null,
  pendingApprovals: null,
  offeringsTotalMinor: null,
  offeringsCurrency: 'TZS',
  upcomingEvents: null,
};

/**
 * Admin dashboard — mockup composition (hero, tinted KPIs, attendance panel,
 * upcoming events, ministries CTA) with live `/api/v1/*` data only.
 */
export function DashboardClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const td = useTranslations('AdminDashboard');
  const { user, church, loading: sessionLoading } = useSession();
  const [counts, setCounts] = useState<DashboardCounts>(EMPTY_COUNTS);
  const [upcoming, setUpcoming] = useState<EventRow[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);

    const results = await Promise.allSettled([
      apiFetch<ListEnvelope<Person> & { meta?: ListMeta }>('/api/v1/people?limit=1'),
      apiFetch<ListEnvelope<Membership> & { meta?: ListMeta }>(
        '/api/v1/memberships?status=active&limit=100',
      ),
      apiFetch<OrganisationalUnit[] | { data: OrganisationalUnit[] }>(
        '/api/v1/organisational-units',
      ),
      apiFetch<ApprovalRequest[] | { data: ApprovalRequest[] }>(
        '/api/v1/approval-requests?status=pending',
      ),
      apiFetch<EventRow[] | { data: EventRow[] }>(
        `/api/v1/events?from=${isoToday()}&limit=5`,
      ),
      apiFetch<Offering[] | { data: Offering[] }>('/api/v1/offerings?limit=30'),
    ]);

    const [
      peopleRes,
      membersRes,
      ministriesRes,
      approvalsRes,
      eventsRes,
      offeringsRes,
    ] = results;

    const nextCounts: DashboardCounts = { ...EMPTY_COUNTS };

    if (peopleRes.status === 'fulfilled') {
      nextCounts.people = countFromEnvelope(peopleRes.value);
    }
    if (membersRes.status === 'fulfilled') {
      nextCounts.members = countFromEnvelope(membersRes.value);
      const meta = (membersRes.value as { meta?: ListMeta }).meta;
      nextCounts.membersMore = Boolean(meta?.hasMore);
    }
    if (ministriesRes.status === 'fulfilled') {
      nextCounts.ministries = asList(ministriesRes.value).length;
    }
    if (approvalsRes.status === 'fulfilled') {
      const list = asList(approvalsRes.value);
      nextCounts.pendingApprovals = list.length;
      setApprovals(list.slice(0, 5));
    } else {
      setApprovals([]);
    }
    if (offeringsRes.status === 'fulfilled') {
      const offerings = asList(offeringsRes.value);
      if (offerings.length > 0) {
        nextCounts.offeringsCurrency = offerings[0]?.currency ?? 'TZS';
        nextCounts.offeringsTotalMinor = offerings.reduce(
          (sum, o) => sum + (o.amountMinor ?? 0),
          0,
        );
      } else {
        nextCounts.offeringsTotalMinor = 0;
      }
    }
    if (eventsRes.status === 'fulfilled') {
      const events = asList(eventsRes.value);
      setUpcoming(events.slice(0, 5));
      nextCounts.upcomingEvents = events.length;
    } else {
      setUpcoming([]);
      nextCounts.upcomingEvents = null;
    }

    setCounts(nextCounts);

    const anySucceeded = results.some((r) => r.status === 'fulfilled');
    if (!anySucceeded) {
      const first = results.find((r) => r.status === 'rejected') as
        | PromiseRejectedResult
        | undefined;
      const reason = first?.reason;
      setError(
        reason instanceof ApiError
          ? reason.message
          : reason instanceof Error
            ? reason.message
            : td('backendUnreachable'),
      );
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount; td is stable for the locale
  }, []);

  useLoadEffect(refresh);

  // Time-of-day greeting is client-only (server clock/timezone differ), so
  // render the neutral fallback until hydrated.
  const isClient = useIsClient();
  const greeting = isClient
    ? buildGreeting((key) => t(key))
    : t('dashboardWelcome');

  const churchLabel = church?.name ?? t('yourChurch');
  // displayName can fall back to the email address; show a tidy first name.
  const rawFirst = user?.displayName?.split(/[\s@._]/)[0] ?? '';
  const firstName = rawFirst ? rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1) : '';
  const heroSrc =
    church?.coverUrl ||
    (church?.coverMediaId
      ? `/api/v1/media/${church.coverMediaId}/content`
      : null) ||
    (church?.config?.branding.coverMediaId
      ? `/api/v1/media/${church.config.branding.coverMediaId}/content`
      : null) ||
    '/brand/imagery/hero-church.jpg';

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* Welcome hero — church cover from Branding, else default scene */}
      <section
        aria-labelledby="dashboard-welcome"
        className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-card"
      >
        <div className="absolute inset-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={heroSrc}
            src={heroSrc}
            alt=""
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/92 to-surface/35" />
        </div>
        <div className="relative flex min-h-[11rem] flex-col justify-center gap-2 px-5 py-7 sm:px-8 sm:py-9 lg:max-w-[58%]">
          <p className="text-xs font-medium tracking-normal text-muted-foreground">
            {sessionLoading ? '…' : churchLabel}
          </p>
          <h1
            id="dashboard-welcome"
            className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            {greeting}
            {firstName ? (
              <>
                {greeting.includes(',') ? '' : ','}{' '}
                <span className="text-[color:var(--brand-gold-ink)]">{firstName}</span>
              </>
            ) : null}
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
            {t('dashboardWhatsHappening', { church: churchLabel })}
          </p>
          <div className="mt-2">
            <Link
              href="/admin/events"
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              <Icon name="plus" size={14} />
              {t('newService')}
            </Link>
          </div>
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-card border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}

      {/* Tinted metrics — mockup row */}
      <section aria-labelledby="dashboard-metrics">
        <h2 id="dashboard-metrics" className="sr-only">
          {t('keyNumbers')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {loading ? (
            <>
              <MetricSkeleton />
              <MetricSkeleton />
              <MetricSkeleton />
              <MetricSkeleton />
            </>
          ) : (
            <>
              <Metric
                label={t('members')}
                value={
                  counts.members === null
                    ? '—'
                    : `${formatCount(counts.members)}${counts.membersMore ? '+' : ''}`
                }
                icon="users"
                tone="peach"
                href="/admin/memberships"
                hint={td('activeMembers')}
              />
              <Metric
                label={td('upcomingEvents')}
                value={formatCount(counts.upcomingEvents)}
                icon="calendar"
                tone="sky"
                href="/admin/events"
                hint={td('upcomingEventsHint')}
              />
              <Metric
                label={td('givingRecent')}
                value={
                  counts.offeringsTotalMinor === null
                    ? '—'
                    : formatMoney(
                        counts.offeringsTotalMinor,
                        counts.offeringsCurrency,
                      )
                }
                icon="wallet"
                tone="sage"
                href="/admin/finance"
                hint={td('givingRecentHint')}
              />
              <Metric
                label={td('ministries')}
                value={formatCount(counts.ministries)}
                icon="hand"
                tone="lavender"
                href="/admin/ministries"
                hint={td('ministriesHint')}
              />
            </>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="min-w-0 lg:col-span-2">
          <Panel
            title={td('recentAttendance')}
            subtitle={td('recentAttendanceSubtitle')}
            linkHref="/admin/reports?report=R-SP-02"
            linkLabel={td('attendanceReportLink')}
          >
            <AttendanceTrend />
          </Panel>
        </div>

        {/* Upcoming events with thumbs */}
        <div className="min-w-0 lg:col-span-3">
          <Panel
            title={td('upcomingEventsPanel')}
            subtitle={td('upcomingEventsPanelSubtitle')}
            linkHref="/admin/events"
          >
            {loading ? (
              <ListSkeleton rows={3} />
            ) : upcoming.length === 0 ? (
              <EmptyState
                icon="calendar"
                tone="sky"
                title={td('noUpcomingServices')}
                description={td('noUpcomingServicesBody')}
                action={
                  <Link
                    href="/admin/events"
                    className={buttonClassName({ variant: 'primary', size: 'sm' })}
                  >
                    <Icon name="plus" size={14} />
                    {td('addEvent')}
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {upcoming.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <EventThumb event={ev} dayLabel={td('day')} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/admin/events/${ev.id}`}
                          className="truncate text-sm font-medium text-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                        >
                          {ev.title}
                        </Link>
                        <StatusPill tone={statusToneForEvent(ev.status)}>
                          {titleCase(ev.status)}
                        </StatusPill>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(ev.serviceDate)}
                        {ev.eventTypeName ? ` · ${ev.eventTypeName}` : ''}
                        {ev.startsAt ? ` · ${formatDateTime(ev.startsAt)}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      {/* Attention strip when approvals exist */}
      {!loading && approvals.length > 0 ? (
        <Panel
          title={td('needsAttention')}
          subtitle={td('pendingApprovals', { count: counts.pendingApprovals ?? 0 })}
          linkHref="/admin/approvals"
          linkLabel={td('review')}
        >
          <ul className="space-y-3">
            {approvals.map((a) => (
              <li key={a.id}>
                <Link
                  href="/admin/approvals"
                  className="block rounded-xl border border-border bg-surface px-3 py-2.5 transition-colors hover:border-foreground/15 hover:bg-surface-muted/50 focus-ring motion-reduce:transition-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {td('awaitingDecision', {
                        subject: titleCase(a.subjectType),
                      })}
                    </p>
                    <StatusPill tone="pending" hideDot>
                      {td('pending')}
                    </StatusPill>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {td('submitted', { date: formatDate(a.createdAt) })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {/* Ministries CTA — mockup gold-tinted band */}
      <section
        aria-labelledby="dashboard-ministries-cta"
        className="relative overflow-hidden rounded-2xl border border-[color:var(--brand-gold-soft)] bg-[color:var(--brand-gold-tint)]"
      >
        <div className="absolute inset-y-0 right-0 w-2/5 opacity-40 sm:opacity-60">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/imagery/faith-hill.jpg"
            alt=""
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[color:var(--brand-gold-tint)] to-transparent" />
        </div>
        <div className="relative flex flex-col gap-3 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-7">
          <div className="max-w-lg">
            <h2
              id="dashboard-ministries-cta"
              className="text-lg font-semibold tracking-tight text-foreground sm:text-xl"
            >
              {td('growInFaith')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {td('growInFaithBody')}
            </p>
          </div>
          <Link
            href="/admin/ministries"
            className={buttonClassName({ variant: 'primary' })}
          >
            {td('exploreMinistries')}
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}

function EventThumb({
  event,
  dayLabel,
}: {
  event: EventRow;
  dayLabel: string;
}): React.ReactElement {
  if (event.posterUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={event.posterUrl}
        alt=""
        className="mt-0.5 h-12 w-12 shrink-0 rounded-xl object-cover"
      />
    );
  }
  const day = event.serviceDate?.slice(8, 10) ?? '—';
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 inline-flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[color:var(--sky-soft)] text-[color:var(--sky)]"
    >
      <span className="text-[10px] font-semibold uppercase leading-none">{dayLabel}</span>
      <span className="text-base font-semibold tabular-nums leading-tight">{day}</span>
    </span>
  );
}

interface AttendanceDay {
  serviceDate: string;
  totalCount: number;
  breakdown?: Record<string, unknown> | null;
}

/**
 * Compact attendance sparkline from R-SP-02 day aggregates.
 * Latest present total + quiet M/W/C/V split; visitors are of-which.
 */
function AttendanceTrend(): React.ReactElement {
  const td = useTranslations('AdminDashboard');
  const [days, setDays] = useState<AttendanceDay[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const load = useCallback(async (): Promise<void> => {
    const since = new Date(Date.now() - 56 * 86_400_000).toISOString().slice(0, 10);
    try {
      const report = await apiFetch<{ data: { days?: AttendanceDay[] } }>(
        `/api/v1/reports/R-SP-02?from=${since}`,
      );
      const rows = (report.data?.days ?? [])
        .filter((d) => d.totalCount > 0)
        .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate))
        .slice(-8);
      setDays(rows);
      setSelectedIndex(rows.length > 0 ? rows.length - 1 : null);
    } catch {
      setUnavailable(true);
      setDays([]);
      setSelectedIndex(null);
    }
  }, []);
  useLoadEffect(load);

  if (days === null) return <Skeleton size="block" />;
  if (days.length === 0) {
    return (
      <EmptyState
        icon="calendar-check"
        tone="sage"
        title={unavailable ? td('attendanceUnavailable') : td('noAttendanceYet')}
        description={
          unavailable ? td('attendanceUnavailableBody') : td('noAttendanceBody')
        }
      />
    );
  }

  const totals = days.map((d) => demographicFromDay(d).total);
  const max = Math.max(...totals, 1);
  const latestIndex = days.length - 1;
  const safeIndex = Math.min(
    selectedIndex ?? latestIndex,
    latestIndex,
  );
  // Newest first — easier to scan than a chart.
  const rows = [...days]
    .map((day, index) => ({ day, index, total: totals[index]! }))
    .reverse()
    .slice(0, 5);
  const selected = days[safeIndex]!;
  const selectedDemo = demographicFromDay(selected);
  const compare =
    safeIndex > 0 ? demographicFromDay(days[safeIndex - 1]!).total : null;
  const change =
    compare !== null ? selectedDemo.total - compare : null;

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold tabular-nums leading-none text-foreground">
            {formatCount(selectedDemo.total)}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {td('presentTotal')}
            <span className="text-border"> · </span>
            {formatDate(selected.serviceDate)}
          </p>
        </div>
        {change !== null ? (
          <p
            className={
              'shrink-0 text-xs font-medium tabular-nums ' +
              (change >= 0
                ? 'text-[color:var(--success-ink)]'
                : 'text-[color:var(--danger-ink)]')
            }
          >
            {change >= 0 ? '+' : ''}
            {formatCount(change)} {td('vsPrevious')}
          </p>
        ) : null}
      </div>

      {selectedDemo.hasSplit ? (
        <p
          className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
          title={td('visitorsOfWhich')}
        >
          <span>
            <span className="tabular-nums font-medium text-foreground">
              {formatCount(selectedDemo.men)}
            </span>{' '}
            {td('men')}
          </span>
          <span>
            <span className="tabular-nums font-medium text-foreground">
              {formatCount(selectedDemo.women)}
            </span>{' '}
            {td('women')}
          </span>
          <span>
            <span className="tabular-nums font-medium text-foreground">
              {formatCount(selectedDemo.children)}
            </span>{' '}
            {td('children')}
          </span>
          <span>
            <span className="tabular-nums font-medium text-foreground">
              {formatCount(selectedDemo.visitors)}
            </span>{' '}
            {td('visitorsShort')}
          </span>
        </p>
      ) : null}

      <ul className="flex flex-col gap-1.5" aria-label={td('attendanceTrendAria')}>
        {rows.map(({ day, index, total }) => {
          const active = index === safeIndex;
          const widthPct = Math.max(8, Math.round((total / max) * 100));
          return (
            <li key={day.serviceDate}>
              <button
                type="button"
                onClick={() => setSelectedIndex(index)}
                className={
                  'grid w-full grid-cols-[5.5rem_2.5rem_1fr] items-center gap-2 rounded-md px-1.5 py-1 text-left focus-ring ' +
                  (active ? 'bg-brand-gold-tint' : 'hover:bg-surface-muted/70')
                }
              >
                <span className="truncate text-xs text-muted-foreground">
                  {formatDate(day.serviceDate)}
                </span>
                <span className="text-right text-xs font-medium tabular-nums text-foreground">
                  {formatCount(total)}
                </span>
                <span className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <span
                    className={
                      'block h-full rounded-full ' +
                      (active
                        ? 'bg-[color:var(--brand-gold)]'
                        : 'bg-[color:var(--brand-gold-soft)]')
                    }
                    style={{ width: `${widthPct}%` }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <figcaption className="sr-only">
        {td('attendanceByDay', {
          summary: days
            .map((d) => {
              const demo = demographicFromDay(d);
              return demo.hasSplit
                ? `${formatDate(d.serviceDate)} ${demo.total} (men ${demo.men}, women ${demo.women}, children ${demo.children}, visitors ${demo.visitors})`
                : `${formatDate(d.serviceDate)} ${demo.total}`;
            })
            .join('; '),
        })}
      </figcaption>
    </figure>
  );
}

function countFromEnvelope<T>(
  envelope: (ListEnvelope<T> & { meta?: ListMeta }) | T[],
): number {
  return asList(envelope).length;
}

function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function statusToneForEvent(status: string): 'neutral' | 'info' | 'warning' | 'success' {
  switch (status) {
    case 'draft':
      return 'neutral';
    case 'scheduled':
    case 'published':
      return 'info';
    case 'cancelled':
      return 'warning';
    case 'completed':
      return 'success';
    default:
      return 'neutral';
  }
}

function buildGreeting(
  translate: (key: 'goodMorning' | 'goodAfternoon' | 'goodEvening') => string,
): string {
  const hour = new Date().getHours();
  if (hour < 5) return translate('goodEvening');
  if (hour < 12) return translate('goodMorning');
  if (hour < 17) return translate('goodAfternoon');
  return translate('goodEvening');
}

function MetricSkeleton(): React.ReactElement {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <Skeleton size="line" className="w-24" />
      <Skeleton size="heading" className="mt-3 w-20" />
      <Skeleton size="line" className="mt-2 w-32" />
    </div>
  );
}

function ListSkeleton({ rows = 3 }: { rows?: number }): React.ReactElement {
  return (
    <ul className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="rounded-xl border border-border bg-surface px-3 py-3">
          <Skeleton size="heading" className="w-1/2" />
          <Skeleton size="line" className="mt-2 w-3/4" />
        </li>
      ))}
    </ul>
  );
}
