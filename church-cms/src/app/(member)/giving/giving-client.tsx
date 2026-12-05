'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Badge,
  Card,
  CardSubtitle,
  CardTitle,
  EmptyState,
  Metric,
  Panel,
  Skeleton,
  StatusPill,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { MemberGift, MemberPledge } from '../_shared/api-types';
import { asList } from '../_shared/as-list';
import { formatMoney, formatRelativeToToday } from '../_shared/formatters';
import { useNameLookup } from '../_shared/use-name-lookup';
import { MemberPartnershipsPanel } from './member-partnerships-panel';
import { MyQueriesPanel } from './my-queries-panel';
import { OfficialGiftsPanel } from './official-gifts-panel';
import { PrivateSundayNotesPanel } from './private-sunday-notes-panel';
import { StatementsPanel } from './statements-panel';

const GIVING_TABS = [
  'overview',
  'sunday',
  'tithes',
  'partnerships',
  'contributions',
  'statements',
] as const;
type GivingTab = (typeof GIVING_TABS)[number];

function parseGivingTab(raw: string | null): GivingTab {
  if (raw && (GIVING_TABS as readonly string[]).includes(raw)) {
    return raw as GivingTab;
  }
  return 'overview';
}

export function GivingClient(): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<GivingTab>(() =>
    parseGivingTab(searchParams.get('tab')),
  );
  const [pledges, setPledges] = useState<MemberPledge[] | null>(null);
  const [gifts, setGifts] = useState<MemberGift[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pledgesForbidden, setPledgesForbidden] = useState(false);
  const fundNames = useNameLookup('/api/v1/funds');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      const [pledgeResult, giftResult] = await Promise.allSettled([
        apiFetch<MemberPledge[] | { data: MemberPledge[] }>(
          '/api/v1/pledges/unpaid?limit=50',
        ),
        apiFetch<MemberGift[] | { data: MemberGift[] }>(
          '/api/v1/member/giving/gifts?limit=50',
        ),
      ]);

      if (cancelled) return;

      if (pledgeResult.status === 'fulfilled') {
        setPledges(asList(pledgeResult.value));
      } else {
        const e = pledgeResult.reason;
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
          setPledgesForbidden(true);
          setPledges([]);
        } else if (e instanceof ApiError) {
          setError(e.message);
        } else {
          setError(t('connection'));
        }
      }

      if (giftResult.status === 'fulfilled') {
        setGifts(asList(giftResult.value));
      } else {
        setGifts([]);
      }

      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const summary = useMemo(() => {
    const list = pledges ?? [];
    const currency = list[0]?.currency ?? gifts?.[0]?.currency ?? 'TZS';
    const totalMinor = list.reduce((sum, p) => sum + p.amountMinor, 0);
    const appliedMinor = list.reduce(
      (sum, p) => sum + (p.appliedMinor ?? 0),
      0,
    );
    const remainingMinor = Math.max(0, totalMinor - appliedMinor);
    return { currency, totalMinor, appliedMinor, remainingMinor, count: list.length };
  }, [pledges, gifts]);

  const tithes = useMemo(
    () => (gifts ?? []).filter((g) => g.isTithe),
    [gifts],
  );
  const otherGifts = useMemo(
    () => (gifts ?? []).filter((g) => !g.isTithe),
    [gifts],
  );

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <header>
        <h1 className="font-[family-name:var(--font-scripture)] text-2xl font-medium tracking-tight text-foreground">
          {t('title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{t('lede')}</p>
      </header>

      <Tabs value={tab} onValueChange={(v) => setTab(parseGivingTab(v))}>
        <TabList aria-label={t('tabsAria')}>
          <Tab value="overview">{t('tabOverview')}</Tab>
          <Tab value="sunday">{t('tabSunday')}</Tab>
          <Tab value="tithes">{t('tabTithes')}</Tab>
          <Tab value="partnerships">{t('tabPartnerships')}</Tab>
          <Tab value="contributions">{t('tabContributions')}</Tab>
          <Tab value="statements">{t('tabStatements')}</Tab>
        </TabList>

        {loading ? (
          <GivingSkeleton />
        ) : error ? (
          <ErrorCard message={error} />
        ) : (
          <>
            <TabPanel value="overview" className="flex flex-col gap-6">
              <OverviewTab
                pledgesForbidden={pledgesForbidden}
                summary={summary}
                titheCount={tithes.length}
                otherGiftCount={otherGifts.length}
                onGo={setTab}
              />
            </TabPanel>

            <TabPanel value="sunday">
              <PrivateSundayNotesPanel />
            </TabPanel>

            <TabPanel value="tithes">
              <OfficialGiftsPanel
                title={t('myTithes')}
                subtitle={t('myTithesSubtitle')}
                emptyTitle={t('noTithesYet')}
                emptyBody={t('noTithesBody')}
                gifts={tithes}
                fundNames={fundNames}
                showTitheBadge
              />
            </TabPanel>

            <TabPanel value="partnerships">
              <MemberPartnershipsPanel />
            </TabPanel>

            <TabPanel value="contributions" className="flex flex-col gap-6">
              {!pledgesForbidden ? (
                <OpenPledgesPanel
                  pledges={pledges ?? []}
                  fundNames={fundNames}
                />
              ) : null}
              <OfficialGiftsPanel
                title={t('myGifts')}
                subtitle={t('myGiftsSubtitle')}
                emptyTitle={t('noGiftsYet')}
                emptyBody={t('noGiftsBody')}
                gifts={otherGifts}
                fundNames={fundNames}
              />
            </TabPanel>

            <TabPanel value="statements">
              <StatementsPanel />
            </TabPanel>
          </>
        )}
      </Tabs>
    </div>
  );
}

function OverviewTab({
  pledgesForbidden,
  summary,
  titheCount,
  otherGiftCount,
  onGo,
}: {
  pledgesForbidden: boolean;
  summary: {
    currency: string;
    totalMinor: number;
    remainingMinor: number;
    count: number;
  };
  titheCount: number;
  otherGiftCount: number;
  onGo: (tab: GivingTab) => void;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');

  return (
    <>
      {!pledgesForbidden ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Metric
            label={t('openPledges')}
            value={summary.count.toString()}
            icon="hand"
            tone="gold"
            hint={
              summary.count === 0 ? t('nothingOutstanding') : t('stillToPay')
            }
          />
          <Metric
            label={t('remaining')}
            value={
              summary.count === 0
                ? '—'
                : formatMoney(summary.remainingMinor, summary.currency)
            }
            icon="wallet"
            tone="gold"
          />
          <Metric
            label={t('pledgedSoFar')}
            value={
              summary.count === 0
                ? '—'
                : formatMoney(summary.totalMinor, summary.currency)
            }
            icon="coin"
            tone="neutral"
          />
        </div>
      ) : null}

      <nav aria-label={t('overviewNavAria')} className="flex flex-col gap-2">
        <OverviewJump
          label={t('overviewJumpSunday')}
          hint={t('overviewJumpSundayHint')}
          onClick={() => onGo('sunday')}
        />
        <OverviewJump
          label={t('overviewJumpTithes')}
          hint={t('overviewJumpCount', { count: titheCount })}
          onClick={() => onGo('tithes')}
        />
        <OverviewJump
          label={t('overviewJumpPartnerships')}
          hint={t('overviewJumpPartnershipsHint')}
          onClick={() => onGo('partnerships')}
        />
        <OverviewJump
          label={t('overviewJumpContributions')}
          hint={t('overviewJumpCount', { count: otherGiftCount })}
          onClick={() => onGo('contributions')}
        />
        <OverviewJump
          label={t('overviewJumpStatements')}
          hint={t('overviewJumpStatementsHintReady')}
          onClick={() => onGo('statements')}
        />
      </nav>

      <MyQueriesPanel />

      <Card padding="md" className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md tone-gold"
        >
          <Icon name="info" size={18} />
        </span>
        <div>
          <CardTitle>{t('howToPay')}</CardTitle>
          <CardSubtitle>{t('howToPayBody')}</CardSubtitle>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone="neutral">{t('mpesaSoon')}</Badge>
            <Badge tone="neutral">{t('tigoSoon')}</Badge>
            <Badge tone="neutral">{t('bankSoon')}</Badge>
          </div>
        </div>
      </Card>
    </>
  );
}

function OverviewJump({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint: string;
  onClick: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/70 bg-surface px-3 py-3 text-left transition-colors hover:bg-surface-muted/50 focus-ring"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </span>
      <Icon name="chevron-right" size={16} className="shrink-0 text-muted-foreground" />
    </button>
  );
}

function OpenPledgesPanel({
  pledges,
  fundNames,
}: {
  pledges: MemberPledge[];
  fundNames: ReadonlyMap<string, string>;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');

  return (
    <Panel title={t('openPledges')} subtitle={t('openPledgesSubtitle')}>
      {pledges.length === 0 ? (
        <EmptyState
          icon="hand"
          tone="gold"
          title={t('allCaughtUp')}
          description={t('allCaughtUpBody')}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {pledges.map((pledge) => {
            const applied = pledge.appliedMinor ?? 0;
            const remaining = Math.max(0, pledge.amountMinor - applied);
            const progress =
              pledge.amountMinor > 0
                ? Math.min(
                    100,
                    Math.round((applied / pledge.amountMinor) * 100),
                  )
                : 0;
            const overdue =
              pledge.dueOn && new Date(pledge.dueOn) < new Date();
            return (
              <li key={pledge.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {fundNames.get(pledge.fundId) ?? t('pledgeFallback')}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t('promised', {
                        amount: formatMoney(
                          pledge.amountMinor,
                          pledge.currency,
                        ),
                      })}
                      {pledge.dueOn
                        ? ` · ${t('due', {
                            when: formatRelativeToToday(pledge.dueOn),
                          })}`
                        : null}
                    </p>
                  </div>
                  <StatusPill tone={overdue ? 'warning' : 'pending'}>
                    {overdue ? t('overdue') : t('open')}
                  </StatusPill>
                </div>
                <div className="mt-3">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t('percentPaid', { progress })}
                  >
                    <div
                      className="h-full rounded-full bg-brand-gold motion-reduce:transition-none"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {t('paid', {
                        amount: formatMoney(applied, pledge.currency),
                      })}
                    </span>
                    <span>
                      {t('toGo', {
                        amount: formatMoney(remaining, pledge.currency),
                      })}
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function GivingSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4 pt-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton size="block" className="h-28 w-full" radius="md" />
        <Skeleton size="block" className="h-28 w-full" radius="md" />
        <Skeleton size="block" className="h-28 w-full" radius="md" />
      </div>
      <Skeleton size="block" className="h-40 w-full" radius="md" />
    </div>
  );
}

function ErrorCard({ message }: { message: string }): React.ReactElement {
  const t = useTranslations('MemberGiving');
  return (
    <Card padding="lg" className="flex items-start gap-3">
      <Icon
        name="alert-circle"
        size={20}
        className="mt-0.5 text-[color:var(--danger-ink)]"
      />
      <div>
        <CardTitle>{t('loadFail')}</CardTitle>
        <CardSubtitle>{message}</CardSubtitle>
      </div>
    </Card>
  );
}
