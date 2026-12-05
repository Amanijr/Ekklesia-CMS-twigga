'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import { EmptyState, Panel, Skeleton, StatusPill } from '@/app/_ekklesia/ui';
import { asList } from '../_shared/as-list';
import { formatRelativeToToday } from '../_shared/formatters';

type MemberQuery = {
  id: string;
  category: string;
  message: string;
  status: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

function tone(
  status: string,
): 'pending' | 'success' | 'warning' | 'neutral' | 'danger' {
  if (status === 'resolved' || status === 'closed') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'in_review') return 'warning';
  return 'pending';
}

export function MyQueriesPanel(): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const [items, setItems] = useState<MemberQuery[] | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<MemberQuery[] | { data: MemberQuery[] }>(
        '/api/v1/member/giving/queries?limit=50',
      );
      setItems(asList(res));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const categoryLabel = (category: string): string => {
    switch (category) {
      case 'incorrect_amount':
        return t('queryIncorrectAmount');
      case 'incorrect_date':
        return t('queryIncorrectDate');
      case 'incorrect_payment_method':
        return t('queryIncorrectMethod');
      case 'missing_receipt':
        return t('queryMissingReceipt');
      case 'missing_tithe':
        return t('queryMissingTithe');
      case 'incorrect_partnership_payment':
        return t('queryIncorrectPartnership');
      case 'partnership_commitment_discrepancy':
        return t('queryPartnershipCommitment');
      case 'incorrect_statement':
        return t('queryIncorrectStatement');
      default:
        return t('queryOther');
    }
  };

  return (
    <Panel title={t('myQueriesTitle')} subtitle={t('myQueriesSubtitle')}>
      {loading || !items ? (
        <Skeleton size="block" className="h-24 w-full" radius="md" />
      ) : items.length === 0 ? (
        <EmptyState
          icon="info"
          tone="gold"
          title={t('noQueriesYet')}
          description={t('noQueriesYetBody')}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((q) => (
            <li key={q.id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {categoryLabel(q.category)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatRelativeToToday(q.createdAt.slice(0, 10))}
                  </p>
                </div>
                <StatusPill tone={tone(q.status)}>
                  {t(`queryStatus_${q.status}` as 'queryStatus_open')}
                </StatusPill>
              </div>
              <p className="mt-2 text-sm text-foreground whitespace-pre-wrap">
                {q.message}
              </p>
              {q.resolutionNote ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('queryFinanceReply')}: {q.resolutionNote}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
