'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, EmptyState, Skeleton, StatusPill } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';

interface ProgrammeItem {
  id: string;
  contentId: string;
  dayNumber: number | null;
  sortOrder: number;
  title?: string;
  contentType?: string;
  status?: string;
  href: string;
}

interface ProgrammeDetail {
  id: string;
  title: string;
  description: string | null;
  durationDays: number | null;
  itemCount: number;
  items: ProgrammeItem[];
  enrolment: {
    status: string;
    currentDayNumber: number;
    completedDayNumbers: number[];
    completedAt: string | null;
  } | null;
}

export function ProgrammeReader({
  programmeId,
}: {
  programmeId: string;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const [data, setData] = useState<ProgrammeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const row = await apiFetch<ProgrammeDetail>(
        `/api/v1/member/pastoral/programmes/${programmeId}`,
      );
      setData(row);
    } catch (e) {
      setData(null);
      setError(e instanceof ApiError ? e.message : t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [programmeId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pb-8">
        <Skeleton size="line" className="w-24" />
        <Skeleton size="heading" className="w-3/4" />
        <Skeleton size="block" className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon="book"
        tone="peach"
        title={t('notFoundTitle')}
        description={error ?? t('notFoundBody')}
        action={
          <Link href="/spiritual-growth?category=programmes">
            <Button variant="secondary" size="sm">
              {t('backHub')}
            </Button>
          </Link>
        }
      />
    );
  }

  const enrol = async (): Promise<void> => {
    setBusy('enrol');
    try {
      const row = await apiFetch<ProgrammeDetail>(
        `/api/v1/member/pastoral/programmes/${programmeId}/enrol`,
        { method: 'POST' },
      );
      setData(row);
    } finally {
      setBusy(null);
    }
  };

  const completeDay = async (dayNumber: number): Promise<void> => {
    setBusy(`day-${dayNumber}`);
    try {
      const row = await apiFetch<ProgrammeDetail>(
        `/api/v1/member/pastoral/programmes/${programmeId}/progress`,
        { method: 'POST', json: { dayNumber } },
      );
      setData(row);
    } finally {
      setBusy(null);
    }
  };

  const completed = new Set(data.enrolment?.completedDayNumbers ?? []);
  const currentDay = data.enrolment?.currentDayNumber ?? 1;

  return (
    <article className="mx-auto flex w-full max-w-lg flex-col gap-6 pb-24">
      <Link
        href="/spiritual-growth?category=programmes"
        className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
      >
        <Icon name="arrow-left" size={16} />
        {t('backHub')}
      </Link>

      <header className="flex flex-col gap-2">
        <p className="text-[0.65rem] font-medium uppercase tracking-wide text-[color:var(--brand-gold-ink)]">
          {t('catProgrammes')}
        </p>
        <h1 className="font-[family-name:var(--font-scripture)] text-2xl font-medium leading-snug text-foreground">
          {data.title}
        </h1>
        {data.description ? (
          <p className="text-sm text-muted-foreground">{data.description}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {data.durationDays
            ? t('programmeDays', { count: data.durationDays })
            : t('programmeItemCount', { count: data.itemCount })}
        </p>
        {data.enrolment ? (
          <StatusPill
            tone={
              data.enrolment.status === 'completed' ? 'success' : 'pending'
            }
          >
            {data.enrolment.status === 'completed'
              ? t('programmeCompleted')
              : t('programmeDayProgress', {
                  day: data.enrolment.currentDayNumber,
                  total: data.durationDays ?? data.itemCount,
                })}
          </StatusPill>
        ) : null}
      </header>

      {!data.enrolment ? (
        <Button
          type="button"
          loading={busy === 'enrol'}
          onClick={() => void enrol()}
        >
          {t('enrolProgramme')}
        </Button>
      ) : null}

      <ul className="flex flex-col gap-2">
        {data.items.map((item) => {
          const day = item.dayNumber ?? item.sortOrder + 1;
          const isDone = completed.has(day);
          const isCurrent = data.enrolment != null && day === currentDay;
          return (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-surface px-4 py-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('programmeDay', { day })}
                  </p>
                  <p className="truncate text-sm font-medium text-foreground">
                    {item.title ?? t('programmeDay', { day })}
                  </p>
                </div>
                {isDone ? (
                  <StatusPill tone="success">{t('completed')}</StatusPill>
                ) : isCurrent ? (
                  <StatusPill tone="pending">{t('continueListening')}</StatusPill>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={item.href}>
                  <Button size="sm" variant="secondary">
                    {t('openDay')}
                  </Button>
                </Link>
                {data.enrolment && !isDone ? (
                  <Button
                    type="button"
                    size="sm"
                    loading={busy === `day-${day}`}
                    onClick={() => void completeDay(day)}
                  >
                    {t('markDayComplete')}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
