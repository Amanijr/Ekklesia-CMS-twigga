'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  Card,
  EmptyState,
  SearchField,
  Skeleton,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  buttonClassName,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { cn } from '@/app/_ekklesia/ui/utils';
import type { MemberEvent } from '../_shared/api-types';
import {
  formatEventTime,
  todayIso,
} from '../_shared/formatters';

type Filter = 'upcoming' | 'past';

const MONTH_KEYS = [
  'monthJan',
  'monthFeb',
  'monthMar',
  'monthApr',
  'monthMay',
  'monthJun',
  'monthJul',
  'monthAug',
  'monthSep',
  'monthOct',
  'monthNov',
  'monthDec',
] as const;

const WEEKDAY_KEYS = [
  'weekdaySun',
  'weekdayMon',
  'weekdayTue',
  'weekdayWed',
  'weekdayThu',
  'weekdayFri',
  'weekdaySat',
] as const;

/**
 * Events — visual-reference-member-side.jpg
 * Upcoming / Past tabs, dark date badge, Register / View Details.
 */
export function MemberEventsClient(): React.ReactElement {
  const t = useTranslations('MemberEvents');
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [events, setEvents] = useState<MemberEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    const today = todayIso();
    const url =
      filter === 'upcoming'
        ? `/api/v1/events?from=${today}&limit=50`
        : `/api/v1/events?to=${today}&limit=50`;
    setLoading(true);
    apiFetch<MemberEvent[]>(url)
      .then((data) => {
        if (cancelled) return;
        setEvents(Array.isArray(data) ? data : []);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError) {
          setError(e.message || t('loadFailDefault'));
        } else {
          setError(t('connection'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, t]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = Array.isArray(events) ? events : [];
    const sorted = list
      .slice()
      .sort((a, b) =>
        filter === 'past'
          ? b.serviceDate.localeCompare(a.serviceDate)
          : a.serviceDate.localeCompare(b.serviceDate),
      );
    if (!q) return sorted;
    return sorted.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.eventTypeName?.toLowerCase().includes(q) ?? false),
    );
  }, [events, search, filter]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-[family-name:var(--font-scripture)] text-2xl font-medium tracking-tight text-foreground">
          {t('title')}
        </h1>
      </header>

      <Tabs
        value={filter}
        onValueChange={(v) => {
          setFilter(v as Filter);
          setLoading(true);
          setError(null);
        }}
      >
        <div className="flex flex-col gap-3">
          <TabList aria-label={t('eventRangeAria')}>
            <Tab value="upcoming">{t('upcoming')}</Tab>
            <Tab value="past">{t('past')}</Tab>
          </TabList>
          <SearchField
            label={t('searchLabel')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder={t('searchPlaceholder')}
          />
        </div>

        <TabPanel value={filter} className="mt-4">
          {loading ? (
            <EventListSkeleton />
          ) : error ? (
            <ErrorCard message={error} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon="calendar"
              tone="sky"
              title={
                filter === 'upcoming' ? t('emptyUpcoming') : t('emptyPast')
              }
              description={
                filter === 'upcoming'
                  ? t('emptyUpcomingBody')
                  : t('emptyPastBody')
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {visible.map((event) => (
                <li key={event.id}>
                  <EventListCard event={event} past={filter === 'past'} />
                </li>
              ))}
            </ul>
          )}
        </TabPanel>
      </Tabs>
    </div>
  );
}

function EventListCard({
  event,
  past,
}: {
  event: MemberEvent;
  past: boolean;
}): React.ReactElement {
  const t = useTranslations('MemberEvents');
  const time = formatEventTime(event.startsAt);
  const day = Number(event.serviceDate.slice(8, 10));
  const weekday = weekdayShort(event.serviceDate, t);
  const month = monthShort(event.serviceDate, t);
  const venue = event.location;

  return (
    <article className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3">
      <div
        aria-hidden
        className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[color:var(--sidebar-background)] text-center text-[color:var(--sidebar-foreground)]"
      >
        <span className="text-[10px] font-medium text-[color:var(--brand-gold)]">
          {weekday}
        </span>
        <span className="text-lg font-medium leading-none tabular-nums">{day}</span>
        <span className="text-[10px] font-medium text-[color:var(--sidebar-muted)]">
          {month}
        </span>
      </div>
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={event.posterUrl || '/brand/imagery/hero-church.jpg'}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-medium text-foreground">
          {event.title}
        </h2>
        <p className="mt-1 truncate text-xs text-muted-foreground tabular-nums">
          {time ? <span>{time}</span> : null}
          {venue ? (
            <span>
              {time ? ' · ' : null}
              {venue}
            </span>
          ) : null}
        </p>
        <div className="mt-2">
          <Link
            href={`/events/${event.id}`}
            className={cn(
              buttonClassName({
                variant: past ? 'secondary' : 'gold',
                size: 'sm',
              }),
              'rounded-xl px-3.5 text-xs',
            )}
          >
            {past ? t('viewDetails') : t('register')}
          </Link>
        </div>
      </div>
    </article>
  );
}

function monthShort(
  iso: string,
  t: ReturnType<typeof useTranslations<'MemberEvents'>>,
): string {
  const m = Number(iso.slice(5, 7));
  const key = MONTH_KEYS[m - 1];
  return key ? t(key) : '';
}

function weekdayShort(
  iso: string,
  t: ReturnType<typeof useTranslations<'MemberEvents'>>,
): string {
  try {
    const d = new Date(`${iso}T12:00:00`);
    const key = WEEKDAY_KEYS[d.getDay()];
    return key ? t(key) : '';
  } catch {
    return '';
  }
}

function EventListSkeleton(): React.ReactElement {
  return (
    <ul className="flex flex-col gap-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <li key={i}>
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <Skeleton size="block" className="aspect-[16/9] w-full rounded-none" />
            <div className="space-y-2 p-4">
              <Skeleton size="heading" />
              <Skeleton size="line" className="w-1/2" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function ErrorCard({ message }: { message: string }): React.ReactElement {
  const t = useTranslations('MemberEvents');
  return (
    <Card padding="lg" className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--danger-ink)]">
        <Icon name="alert-circle" size={16} />
        {t('loadFailTitle')}
      </div>
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button
        variant="secondary"
        iconLeft="refresh"
        onClick={() => window.location.reload()}
      >
        {t('tryAgain')}
      </Button>
    </Card>
  );
}
