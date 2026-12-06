'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError, useLoadEffect, useSession } from '@/app/_ekklesia/session';
import {
  buttonClassName,
  EmptyState,
  Metric,
  PageHeader,
  Panel,
  Skeleton,
  StatusPill,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { Fund, Pledge } from '../../_lib/api-types';
import { formatCount, formatDate, formatMoney, titleCase } from '../../_lib/format';
import { isFinanceWorkspace } from '../../_lib/finance-workspace';
import { WelcomeHero } from '../../_components/welcome-hero';

interface FinancialAccountBalance {
  id: string;
  code: string;
  name: string;
  kind: string;
  currency: string;
  status: string;
  balanceMinor?: number;
}

interface FinanceOverview {
  from: string;
  to: string;
  currency: string;
  postedIncomeMinor: number;
  postedExpenseMinor: number;
  netMinor: number;
  cashPositionMinor: number;
  financialAccounts: FinancialAccountBalance[];
  funds: Fund[];
  unpaidPledges: Pledge[];
}

/**
 * Finance landing — metrics from posted journals, cashbook balances, unpaid pledges.
 */
export function FinanceOverviewClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const { session } = useSession();
  const financeWorkspace = isFinanceWorkspace(session?.permissions ?? []);
  const [overview, setOverview] = useState<FinanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<FinanceOverview>('/api/v1/finance/overview');
      setOverview(data);
    } catch (err) {
      setOverview(null);
      setError(
        err instanceof ApiError
          ? `${err.status} ${err.message}`
          : err instanceof Error
            ? err.message
            : tf('unavailable'),
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  useLoadEffect(load);

  const currency = overview?.currency ?? 'TZS';
  const funds = overview?.funds ?? [];
  const unpaidPledges = overview?.unpaidPledges ?? [];
  const fas = overview?.financialAccounts ?? [];

  const headerActions = (
    <>
      <Link
        href="/admin/finance/settings"
        className={buttonClassName({ variant: 'secondary' })}
      >
        <Icon name="settings" size={14} />
        {tf('settings')}
      </Link>
      <Link
        href="/admin/finance/offerings"
        className={buttonClassName({ variant: 'primary' })}
      >
        <Icon name="coin" size={14} />
        {tf('offerings')}
      </Link>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      {financeWorkspace ? (
        // Finance-only users have no admin dashboard — this page is their home.
        <WelcomeHero subtitle={t('financeLede')} actions={headerActions} />
      ) : (
        <PageHeader
          title={t('finance')}
          lede={t('financeLede')}
          actions={headerActions}
        />
      )}

      {error ? (
        <p className="rounded-md border border-[color:var(--warning-soft)] bg-[color:var(--warning-soft)] px-3 py-2 text-sm text-[color:var(--warning-ink)]">
          {tf('loadErrorLabel', { label: tf('overview'), detail: error })}
        </p>
      ) : null}

      <section aria-labelledby="finance-metrics">
        <h2 id="finance-metrics" className="sr-only">
          {tf('givingMetrics')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={tf('postedIncome')}
            value={loading ? '—' : formatMoney(overview?.postedIncomeMinor ?? 0, currency)}
            icon="coin"
            tone="peach"
            href="/admin/reports?report=R-FIN-01"
            hint={
              overview
                ? tf('periodHint', { from: overview.from, to: overview.to })
                : tf('fromPostedJournals')
            }
          />
          <Metric
            label={tf('postedExpense')}
            value={loading ? '—' : formatMoney(overview?.postedExpenseMinor ?? 0, currency)}
            icon="card"
            tone="neutral"
            href="/admin/finance/expenses"
            hint={tf('fromPostedJournals')}
          />
          <Metric
            label={tf('cashPosition')}
            value={loading ? '—' : formatMoney(overview?.cashPositionMinor ?? 0, currency)}
            icon="wallet"
            tone="gold"
            href="/admin/finance/settings"
            hint={tf('financialAccountsHint')}
          />
          <Metric
            label={tf('stillOwed')}
            value={
              loading
                ? '—'
                : formatMoney(
                    unpaidPledges.reduce(
                      (s, p) =>
                        s + Math.max(0, (p.amountMinor ?? 0) - (p.appliedMinor ?? 0)),
                      0,
                    ),
                    currency,
                  )
            }
            icon="alert-circle"
            tone="sage"
            href="/admin/finance/pledges"
            hint={tf('openCount', { count: unpaidPledges.length })}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title={tf('financialAccounts')}
          subtitle={tf('financialAccountsSubtitle')}
          linkHref="/admin/finance/settings"
        >
          {loading ? (
            <Skeleton size="block" />
          ) : fas.length === 0 ? (
            <EmptyState
              icon="wallet"
              tone="gold"
              title={tf('noFinancialAccountsYet')}
              description={tf('noFinancialAccountsBody')}
              action={
                <Link
                  href="/admin/finance/settings"
                  className={buttonClassName({ variant: 'primary', size: 'sm' })}
                >
                  {tf('openSettings')}
                </Link>
              }
            />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('type')}</TH>
                    <TH className="text-right">{tf('balance')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {fas.slice(0, 8).map((f) => (
                    <TR key={f.id}>
                      <TD className="font-mono text-xs">{f.code}</TD>
                      <TD className="font-medium text-foreground">{f.name}</TD>
                      <TD className="text-sm text-muted-foreground">
                        {titleCase(f.kind.replace(/_/g, ' '))}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {formatMoney(f.balanceMinor ?? 0, f.currency)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </Panel>

        <Panel
          title={tf('funds')}
          subtitle={tf('fundsPanelSubtitle')}
          linkHref="/admin/finance/funds"
        >
          {loading ? (
            <Skeleton size="block" />
          ) : funds.length === 0 ? (
            <EmptyState
              icon="briefcase"
              tone="gold"
              title={tf('noFundsYet')}
              description={tf('noFundsOverviewBody')}
              action={
                <Link
                  href="/admin/finance/settings"
                  className={buttonClassName({ variant: 'primary', size: 'sm' })}
                >
                  {tf('openSettings')}
                </Link>
              }
            />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('type')}</TH>
                    <TH>{tf('status')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {funds.slice(0, 6).map((f) => (
                    <TR key={f.id}>
                      <TD className="font-mono text-xs">{f.code}</TD>
                      <TD className="font-medium text-foreground">{f.name}</TD>
                      <TD className="text-sm text-muted-foreground">
                        {titleCase(f.fundType)}
                      </TD>
                      <TD>
                        <StatusPill
                          tone={f.status === 'active' ? 'success' : 'neutral'}
                        >
                          {f.status === 'active' ? tf('statusActive') : titleCase(f.status)}
                        </StatusPill>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </Panel>
      </div>

      <Panel
        title={tf('openPledges')}
        subtitle={tf('openPledgesSubtitle')}
        linkHref="/admin/finance/pledges"
      >
        {loading ? (
          <Skeleton size="block" />
        ) : unpaidPledges.length === 0 ? (
          <EmptyState
            icon="check-circle"
            tone="sage"
            title={tf('allPledgesUpToDate')}
            description={tf('allPledgesUpToDateBody')}
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('amount')}</TH>
                  <TH>{tf('applied')}</TH>
                  <TH>{tf('stillOwed')}</TH>
                  <TH>{tf('due')}</TH>
                  <TH>{tf('status')}</TH>
                </TR>
              </THead>
              <TBody>
                {unpaidPledges.slice(0, 8).map((p) => (
                  <TR key={p.id}>
                    <TD className="font-medium">
                      {formatMoney(p.amountMinor, p.currency)}
                    </TD>
                    <TD className="tabular-nums">
                      {formatMoney(p.appliedMinor ?? 0, p.currency)}
                    </TD>
                    <TD className="tabular-nums font-medium text-foreground">
                      {formatMoney(
                        Math.max(0, (p.amountMinor ?? 0) - (p.appliedMinor ?? 0)),
                        p.currency,
                      )}
                    </TD>
                    <TD className="text-sm text-muted-foreground">
                      {p.dueOn ? formatDate(p.dueOn) : '—'}
                    </TD>
                    <TD>
                      <StatusPill tone={pledgeStatusTone(p.status)}>
                        {pledgeStatusLabel(p.status, tf)}
                      </StatusPill>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      {!loading && overview ? (
        <p className="text-xs text-muted-foreground">
          {tf('activeFunds')}: {formatCount(funds.filter((f) => f.status === 'active').length)}
          {' · '}
          {tf('netPosted')}: {formatMoney(overview.netMinor, currency)}
        </p>
      ) : null}
    </div>
  );
}

function pledgeStatusTone(
  status: string,
): 'pending' | 'success' | 'warning' | 'neutral' {
  switch (status) {
    case 'open':
      return 'pending';
    case 'partial':
      return 'warning';
    case 'fulfilled':
      return 'success';
    default:
      return 'neutral';
  }
}

type FinanceT = (key: string, values?: Record<string, string | number>) => string;

function pledgeStatusLabel(status: string, tf: FinanceT): string {
  switch (status) {
    case 'open':
      return tf('statusOpen');
    case 'partial':
      return tf('statusPartial');
    case 'fulfilled':
      return tf('statusFulfilled');
    case 'cancelled':
      return tf('statusCancelled');
    default:
      return titleCase(status);
  }
}
