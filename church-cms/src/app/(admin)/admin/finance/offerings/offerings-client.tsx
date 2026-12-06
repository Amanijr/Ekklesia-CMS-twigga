'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError, useLoadEffect, useRole } from '@/app/_ekklesia/session';
import {
  Button,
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
  useToast,
} from '@/app/_ekklesia/ui';
import type { Fund, Offering } from '../../../_lib/api-types';
import { formatDate, formatMoney } from '../../../_lib/format';
import { asList } from '../../../_lib/list';
import { CreateOfferingDialog } from './create-offering-dialog';

type OfferingTone = 'pending' | 'success' | 'warning' | 'danger' | 'neutral';

function statusTone(status: string): OfferingTone {
  switch (status) {
    case 'posted':
      return 'success';
    case 'verified':
      return 'success';
    case 'rejected':
      return 'danger';
    case 'recorded':
    default:
      return 'pending';
  }
}

export function OfferingsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const tc = useTranslations('Common');
  const { push } = useToast();
  const { can } = useRole();
  const canWrite = can('offerings:write');
  const canVerify = can('offerings:verify');
  const canSeePerson = can('people:read_restricted');

  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [summaryDate, setSummaryDate] = useState('');
  const [summaryTotal, setSummaryTotal] = useState<number | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [offRes, fundRes] = await Promise.all([
        apiFetch<Offering[] | { data: Offering[] }>(
          '/api/v1/offerings?limit=100',
        ),
        apiFetch<Fund[] | { data: Fund[] }>('/api/v1/funds'),
      ]);
      setOfferings(asList(offRes));
      setFunds(asList(fundRes));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : tf('unableLoadOfferings'),
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  useLoadEffect(load);

  // Default summary date client-side (avoid prerender clock).
  const [didInitDate, setDidInitDate] = useState(false);
  if (!didInitDate) {
    setDidInitDate(true);
    setSummaryDate(new Date().toISOString().slice(0, 10));
  }

  const loadSummary = useCallback(
    async (date: string): Promise<void> => {
      if (!date) return;
      try {
        const res = await apiFetch<{
          totals: { count: number; amountMinor: number };
        }>(`/api/v1/offerings/summary?serviceDate=${encodeURIComponent(date)}`);
        setSummaryTotal(res.totals.amountMinor);
      } catch {
        setSummaryTotal(null);
      }
    },
    [],
  );

  useLoadEffect(() => {
    if (summaryDate) void loadSummary(summaryDate);
  });

  const runAction = async (
    offering: Offering,
    action: 'verify' | 'reject' | 'post',
  ): Promise<void> => {
    if (actionId) return;
    setActionId(offering.id);
    try {
      const path =
        action === 'verify'
          ? `/api/v1/offerings/${offering.id}/verify`
          : action === 'reject'
            ? `/api/v1/offerings/${offering.id}/reject`
            : `/api/v1/offerings/${offering.id}/post`;
      await apiFetch<Offering>(path, {
        method: 'POST',
        json: action === 'reject' ? {} : undefined,
      });
      push({
        tone: action === 'reject' ? 'warning' : 'success',
        title:
          action === 'verify'
            ? tf('offeringVerified')
            : action === 'reject'
              ? tf('offeringRejected')
              : tf('offeringPosted'),
        message: formatMoney(offering.amountMinor, offering.currency),
      });
      void load();
      if (summaryDate) void loadSummary(summaryDate);
    } catch (err) {
      push({
        tone: 'danger',
        title: tf('couldNotUpdateOffering'),
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : tf('somethingWrong'),
      });
    } finally {
      setActionId(null);
    }
  };

  const currency = offerings[0]?.currency ?? 'TZS';
  const total = offerings.reduce((sum, o) => sum + (o.amountMinor ?? 0), 0);
  const postedTotal = offerings
    .filter((o) => o.status === 'posted')
    .reduce((sum, o) => sum + (o.amountMinor ?? 0), 0);
  const awaitingVerify = offerings
    .filter((o) => o.status === 'recorded')
    .reduce((sum, o) => sum + (o.amountMinor ?? 0), 0);
  const fundMap = Object.fromEntries(funds.map((f) => [f.id, f] as const));

  const statusLabel = (status: string): string => {
    switch (status) {
      case 'recorded':
        return tf('statusRecorded');
      case 'verified':
        return tf('statusVerified');
      case 'posted':
        return tf('posted');
      case 'rejected':
        return tf('statusRejected');
      default:
        return status;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('offerings')}
        lede={t('offeringsLede')}
        actions={
          canWrite ? (
            <Button
              iconLeft="plus"
              onClick={() => setCreateOpen(true)}
              disabled={funds.length === 0}
            >
              {tf('recordOffering')}
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <Metric
          label={tf('totalRecorded')}
          value={loading ? '—' : formatMoney(total, currency)}
          icon="coin"
          tone="peach"
        />
        <Metric
          label={tf('awaitingVerification')}
          value={loading ? '—' : formatMoney(awaitingVerify, currency)}
          icon="clock"
          tone="gold"
        />
        <Metric
          label={tf('postedToLedger')}
          value={loading ? '—' : formatMoney(postedTotal, currency)}
          icon="check-circle"
          tone="sage"
        />
        <Metric
          label={tf('dayTotal')}
          value={
            summaryTotal === null
              ? '—'
              : formatMoney(summaryTotal, currency)
          }
          icon="calendar"
          tone="neutral"
          hint={summaryDate || undefined}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{tf('summaryDate')}</span>
          <input
            type="date"
            className="rounded-md border border-border bg-background px-3 py-2"
            value={summaryDate}
            onChange={(e) => {
              const next = e.target.value;
              setSummaryDate(next);
              void loadSummary(next);
            }}
          />
        </label>
      </div>

      {funds.length === 0 && !loading ? (
        <div className="rounded-md border border-[color:var(--warning-soft)] bg-[color:var(--warning-soft)] px-3 py-2 text-sm text-[color:var(--warning-ink)]">
          {tf('createFundFirst')}
        </div>
      ) : null}

      <Panel title={tf('allOfferings')} subtitle={error ?? undefined} flush>
        {error ? (
          <div className="px-5 py-8 text-center text-sm text-[color:var(--danger-ink)]">
            {error}
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={load}>
                {tc('retry')}
              </Button>
            </div>
          </div>
        ) : loading && offerings.length === 0 ? (
          <div className="px-5 py-6 space-y-3">
            <Skeleton size="block" />
            <Skeleton size="block" />
          </div>
        ) : offerings.length === 0 ? (
          <EmptyState
            icon="coin"
            tone="peach"
            title={tf('noOfferingsRecorded')}
            description={tf('noOfferingsBody')}
            action={
              canWrite ? (
                <Button
                  iconLeft="plus"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                  disabled={funds.length === 0}
                >
                  {tf('recordOffering')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('serviceDate')}</TH>
                  <TH>{tf('amount')}</TH>
                  <TH>{tf('fund')}</TH>
                  <TH>{tf('method')}</TH>
                  <TH>{tf('attribution')}</TH>
                  <TH>{tf('status')}</TH>
                  <TH>{tf('note')}</TH>
                  <TH className="w-40">
                    <span className="sr-only">{tf('actions')}</span>
                  </TH>
                </TR>
              </THead>
              <TBody>
                {offerings.map((o) => {
                  const busy = actionId === o.id;
                  const canPostRow =
                    o.status === 'verified' &&
                    Boolean(o.incomeAccountId && o.depositAccountId);
                  return (
                    <TR key={o.id}>
                      <TD className="text-sm">{formatDate(o.serviceDate)}</TD>
                      <TD className="font-medium tabular-nums">
                        {formatMoney(o.amountMinor, o.currency)}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {o.fundId ? fundMap[o.fundId]?.name ?? '—' : '—'}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {o.paymentMethod
                          ? tf(`payment_${o.paymentMethod}` as 'payment_cash')
                          : '—'}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {o.attributed
                          ? canSeePerson && o.personId
                            ? o.personId.slice(0, 8)
                            : tf('attributedPrivate')
                          : tf('anonymousGift')}
                      </TD>
                      <TD>
                        <StatusPill tone={statusTone(o.status)} hideDot>
                          {statusLabel(o.status)}
                        </StatusPill>
                      </TD>
                      <TD className="text-sm text-muted-foreground max-w-xs truncate">
                        {o.note ?? o.reference ?? '—'}
                      </TD>
                      <TD>
                        <div className="flex flex-wrap gap-1">
                          {canVerify && o.status === 'recorded' ? (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                loading={busy}
                                disabled={actionId !== null}
                                onClick={() => {
                                  void runAction(o, 'verify');
                                }}
                              >
                                {tf('verify')}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                loading={busy}
                                disabled={actionId !== null}
                                onClick={() => {
                                  void runAction(o, 'reject');
                                }}
                              >
                                {tf('reject')}
                              </Button>
                            </>
                          ) : null}
                          {canWrite && o.status === 'verified' ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={busy}
                              disabled={!canPostRow || actionId !== null}
                              title={
                                canPostRow
                                  ? tf('postOfferingTitle')
                                  : tf('accountsRequiredToPost')
                              }
                              onClick={() => {
                                void runAction(o, 'post');
                              }}
                            >
                              {tf('post')}
                            </Button>
                          ) : null}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      {canWrite ? (
        <CreateOfferingDialog
          open={createOpen}
          funds={funds}
          onClose={() => setCreateOpen(false)}
          onCreated={(o) => {
            push({
              tone: 'success',
              title: tf('offeringRecorded'),
              message: formatMoney(o.amountMinor, o.currency),
            });
            setCreateOpen(false);
            void load();
            if (summaryDate) void loadSummary(summaryDate);
          }}
        />
      ) : null}
    </div>
  );
}
