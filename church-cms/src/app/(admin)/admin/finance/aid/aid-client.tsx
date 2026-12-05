'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  PageHeader,
  Panel,
  StatusPill,
  useToast,
} from '@/app/_ekklesia/ui';
import { ListState } from '../../../_components/kit';
import { formatDateTime } from '../../../_lib/format';

interface AidRequest {
  id: string;
  serviceType: string;
  status: string;
  aidKind: string | null;
  amountMinor: number | null;
  currency: string | null;
  memberNote: string | null;
  linkedExpenseId: string | null;
  createdAt: string;
}

export function FinanceAidClient(): React.ReactElement {
  const t = useTranslations('AdminCare');
  const { push } = useToast();
  const [items, setItems] = useState<AidRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const res = await apiFetch<{ data: AidRequest[] }>(
        '/api/v1/finance/aid-requests?limit=100',
      );
      setItems(res.data ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('loadError');
      if (msg.toLowerCase().includes('forbidden')) setForbidden(true);
      setError(msg);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t]);
  useLoadEffect(load);

  const startExpense = async (id: string): Promise<void> => {
    setBusyId(id);
    try {
      const res = await apiFetch<{ expense: { id: string } }>(
        `/api/v1/finance/aid-requests/${id}/start-expense`,
        { method: 'POST' },
      );
      push({
        tone: 'success',
        title: t('expenseStarted'),
        message: t('expenseStartedDetail'),
      });
      void load();
      if (res.expense?.id) {
        // stay on page; finance continues in expenses UI
      }
    } catch (err) {
      push({
        tone: 'danger',
        title: t('actionFailed'),
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyId(null);
    }
  };

  const markComplete = async (id: string): Promise<void> => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/finance/aid-requests/${id}/complete`, {
        method: 'POST',
      });
      push({ tone: 'success', title: t('completed'), message: '' });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        title: t('actionFailed'),
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('financeAidTitle')}
        lede={t('financeAidLede')}
        eyebrow={<Link href="/admin/care">{t('title')}</Link>}
      />
      <Panel title={t('awaitingFinance')} flush>
        <ListState
          loading={loading}
          error={error}
          forbidden={forbidden}
          isEmpty={items.length === 0}
          onRetry={() => void load()}
          empty={{ icon: 'check-circle', title: t('financeEmpty') }}
        >
          <ul className="divide-y divide-border">
            {items.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground">
                      {r.aidKind ?? t('type_financial_aid')}
                    </p>
                    <StatusPill tone="pending">{r.status}</StatusPill>
                  </div>
                  <p className="mt-1 text-sm tabular-nums text-foreground">
                    {r.amountMinor != null
                      ? `${(r.amountMinor / 100).toLocaleString()} ${r.currency}`
                      : '—'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(r.createdAt)}
                  </p>
                  {r.memberNote ? (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {r.memberNote}
                    </p>
                  ) : null}
                  {r.linkedExpenseId ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('linkedExpense')}: {r.linkedExpenseId.slice(0, 8)}…
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  {!r.linkedExpenseId ? (
                    <Button
                      size="sm"
                      loading={busyId === r.id}
                      onClick={() => void startExpense(r.id)}
                    >
                      {t('startExpense')}
                    </Button>
                  ) : (
                    <>
                      <Link
                        href="/admin/finance/expenses"
                        className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-muted focus-ring"
                      >
                        {t('openExpenses')}
                      </Link>
                      <Button
                        size="sm"
                        loading={busyId === r.id}
                        onClick={() => void markComplete(r.id)}
                      >
                        {t('complete')}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </ListState>
      </Panel>
    </div>
  );
}
