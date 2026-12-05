'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Avatar,
  Badge,
  EmptyState,
  SearchField,
  Skeleton,
  StatusPill,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type {
  MemberDirectoryEntry,
  MemberParticipationRequest,
} from '../_shared/api-types';
import { useNameLookup } from '../_shared/use-name-lookup';

/**
 * Ministries & Groups — visual-reference-member-side.jpg
 * My Groups / Discover tabs; thumbnail rows with Active Member badge.
 */
export function CommunityClient(): React.ReactElement {
  const t = useTranslations('MemberCommunity');
  const [participations, setParticipations] = useState<
    MemberParticipationRequest[] | null
  >(null);
  const [directory, setDirectory] = useState<MemberDirectoryEntry[] | null>(
    null,
  );
  const [participationError, setParticipationError] = useState<string | null>(
    null,
  );
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('mine');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [pResult, dResult] = await Promise.allSettled([
        apiFetch<MemberParticipationRequest[]>(
          '/api/v1/participation-requests/me?limit=50',
        ),
        apiFetch<MemberDirectoryEntry[]>('/api/v1/directory?limit=50'),
      ]);
      if (cancelled) return;
      if (pResult.status === 'fulfilled') setParticipations(pResult.value);
      else setParticipationError(messageFor(pResult.reason, t));
      if (dResult.status === 'fulfilled') setDirectory(dResult.value);
      else setDirectoryError(messageFor(dResult.reason, t));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const ministryNames = useNameLookup('/api/v1/organisational-units?limit=100');
  const ministryName = (unitId: string): string =>
    ministryNames.get(unitId) ?? t('ministryFallback');

  const participationList = Array.isArray(participations)
    ? participations
    : [];
  const approved = useMemo(
    () => participationList.filter((p) => p.status === 'approved'),
    [participationList],
  );
  const pending = useMemo(
    () => participationList.filter((p) => p.status === 'pending'),
    [participationList],
  );

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = Array.isArray(directory) ? directory : [];
    if (!q) return list;
    return list.filter(
      (entry) =>
        entry.displayName.toLowerCase().includes(q) ||
        (Array.isArray(entry.ministries) &&
          entry.ministries.some((m) => m.name.toLowerCase().includes(q))),
    );
  }, [directory, search]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-[family-name:var(--font-scripture)] text-2xl font-medium tracking-tight text-foreground">
          {t('title')}
        </h1>
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabList aria-label={t('viewAria')}>
          <Tab value="mine">{t('mine')}</Tab>
          <Tab value="directory">{t('directory')}</Tab>
        </TabList>

        <TabPanel value="mine" className="mt-4 flex flex-col gap-4">
          {loading ? (
            <RowSkeleton count={3} />
          ) : participationError ? (
            <ErrorRow message={participationError} />
          ) : approved.length === 0 ? (
            <EmptyState
              icon="users"
              tone="sage"
              title={t('notJoined')}
              description={t('notJoinedBody')}
            />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {approved.map((p) => (
                <MinistryRow
                  key={p.id}
                  label={ministryName(p.organisationalUnitId)}
                  status={t('active')}
                  mine
                />
              ))}
            </ul>
          )}

          {pending.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {pending.map((p) => (
                <MinistryRow
                  key={p.id}
                  label={ministryName(p.organisationalUnitId)}
                  status={t('awaiting')}
                  mine={false}
                  pending
                />
              ))}
            </ul>
          ) : null}

          <button
            type="button"
            onClick={() => setTab('directory')}
            className="inline-flex items-center justify-center gap-1 pt-1 text-sm font-medium text-[color:var(--brand-gold-ink)] hover:underline focus-ring rounded-sm"
          >
            {t('exploreAll')}
            <Icon name="arrow-right" size={16} />
          </button>
        </TabPanel>

        <TabPanel value="directory" className="mt-4 flex flex-col gap-4">
          <SearchField
            label={t('searchLabel')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder={t('searchPlaceholder')}
          />

          {loading ? (
            <RowSkeleton count={4} />
          ) : directoryError ? (
            <ErrorRow message={directoryError} />
          ) : filteredDirectory.length === 0 ? (
            <EmptyState
              icon="users"
              tone="sage"
              title={
                (Array.isArray(directory) ? directory.length : 0) === 0
                  ? t('directoryEmpty')
                  : t('noMatch')
              }
              description={
                (Array.isArray(directory) ? directory.length : 0) === 0
                  ? t('directoryEmptyBody')
                  : t('noMatchBody')
              }
            />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {filteredDirectory.map((entry) => (
                <li
                  key={entry.personId}
                  className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3"
                >
                  <Avatar name={entry.displayName} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {entry.displayName}
                    </p>
                    {Array.isArray(entry.ministries) &&
                    entry.ministries.length > 0 ? (
                      <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        {entry.ministries.slice(0, 2).map((m, i) => (
                          <span key={m.organisationalUnitId}>
                            {i > 0 ? ' · ' : null}
                            {m.name}
                          </span>
                        ))}
                        {entry.ministries.length > 2 ? (
                          <Badge tone="neutral">
                            +{entry.ministries.length - 2}
                          </Badge>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabPanel>
      </Tabs>
    </div>
  );
}

function MinistryRow({
  label,
  status,
  mine,
  pending,
}: {
  label: string;
  status: string;
  mine: boolean;
  pending?: boolean;
}): React.ReactElement {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-border/70 bg-surface p-3">
      <span
        aria-hidden
        className="inline-flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-muted text-muted-foreground"
      >
        <Icon name="users" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <StatusPill tone={pending ? 'pending' : mine ? 'success' : 'neutral'}>
            {status}
          </StatusPill>
        </div>
      </div>
    </li>
  );
}

function RowSkeleton({ count }: { count: number }): React.ReactElement {
  return (
    <div className="flex flex-col gap-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} size="block" className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  );
}

function ErrorRow({ message }: { message: string }): React.ReactElement {
  return (
    <p className="rounded-2xl border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]">
      {message}
    </p>
  );
}

function messageFor(
  reason: unknown,
  t: ReturnType<typeof useTranslations<'MemberCommunity'>>,
): string {
  if (reason instanceof ApiError) return reason.message || t('loadListFail');
  return t('somethingWrong');
}
