'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  PageHeader,
  Panel,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState, useRowAction } from '../../../_components/kit';
import { formatDateTime } from '../../../_lib/format';

type QueryRow = {
  id: string;
  category: string;
  subjectType: string | null;
  subjectId: string | null;
  message: string;
  status: string;
  personId: string;
  personDisplayName: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

function statusTone(
  status: string,
): 'pending' | 'success' | 'warning' | 'neutral' | 'danger' {
  if (status === 'resolved' || status === 'closed') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'in_review') return 'warning';
  return 'pending';
}

export function GivingQueriesClient(): React.ReactElement {
  const t = useTranslations('AdminFinance');
  const { can } = useRole();
  const allowed =
    can('offerings:write') ||
    can('offerings:verify') ||
    can('finance_reports:read') ||
    can('partnerships:confidential_read');
  const [items, setItems] = useState<QueryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(!allowed);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [decideFor, setDecideFor] = useState<{
    row: QueryRow;
    action: 'resolve' | 'reject';
  } | null>(null);
  const { busyKey, run } = useRowAction();
  const { push } = useToast();

  const load = useCallback(async (): Promise<void> => {
    if (!allowed) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const qs =
        filter === 'open'
          ? '?status=open&limit=100'
          : '?limit=100';
      const res = await apiFetch<{ data: QueryRow[] }>(
        `/api/v1/finance/giving-queries${qs}`,
      );
      let rows = res.data ?? [];
      if (filter === 'open') {
        const review = await apiFetch<{ data: QueryRow[] }>(
          '/api/v1/finance/giving-queries?status=in_review&limit=100',
        );
        rows = [...rows, ...(review.data ?? [])];
      }
      setItems(rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('couldNotLoadQueries');
      if (msg.toLowerCase().includes('forbidden')) setForbidden(true);
      setError(msg);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [allowed, filter, t]);

  useLoadEffect(load);

  const quickAction = async (
    id: string,
    action: 'review' | 'close' | 'reopen',
  ): Promise<void> => {
    const ok = await run(`${id}:${action}`, () =>
      apiFetch(`/api/v1/finance/giving-queries/${id}/decide`, {
        method: 'POST',
        json: { action },
      }),
      {
        success: t('queryActionOk'),
        failure: t('queryActionFailed'),
      },
    );
    if (ok) void load();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('givingQueriesTitle')}
        lede={t('givingQueriesLede')}
      />

      <div className="flex gap-2">
        <Button
          size="sm"
          variant={filter === 'open' ? 'primary' : 'secondary'}
          onClick={() => setFilter('open')}
        >
          {t('queriesOpen')}
        </Button>
        <Button
          size="sm"
          variant={filter === 'all' ? 'primary' : 'secondary'}
          onClick={() => setFilter('all')}
        >
          {t('queriesAll')}
        </Button>
      </div>

      <Panel title={t('givingQueriesQueue')} flush>
        <ListState
          loading={loading}
          error={error}
          forbidden={forbidden}
          isEmpty={items.length === 0}
          onRetry={() => void load()}
          empty={{
            icon: 'check-circle',
            title: t('noGivingQueries'),
            description: t('noGivingQueriesBody'),
          }}
        >
          <ul className="flex flex-col divide-y divide-border">
            {items.map((row) => (
              <li key={row.id} className="flex flex-col gap-3 px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {row.personDisplayName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t(`queryCat_${row.category}` as 'queryCat_other')} ·{' '}
                      {formatDateTime(row.createdAt)}
                    </p>
                  </div>
                  <StatusPill tone={statusTone(row.status)}>
                    {t(`queryStatus_${row.status}` as 'queryStatus_open')}
                  </StatusPill>
                </div>
                <p className="text-sm text-foreground whitespace-pre-wrap">
                  {row.message}
                </p>
                {row.resolutionNote ? (
                  <p className="text-xs text-muted-foreground">
                    {t('resolutionNoteLabel')}: {row.resolutionNote}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {row.status === 'open' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyKey === `${row.id}:review`}
                      disabled={busyKey !== null}
                      onClick={() => void quickAction(row.id, 'review')}
                    >
                      {t('markInReview')}
                    </Button>
                  ) : null}
                  {row.status === 'open' || row.status === 'in_review' ? (
                    <>
                      <Button
                        size="sm"
                        loading={busyKey === `${row.id}:resolve`}
                        disabled={busyKey !== null}
                        onClick={() =>
                          setDecideFor({ row, action: 'resolve' })
                        }
                      >
                        {t('resolveQuery')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busyKey === `${row.id}:reject`}
                        disabled={busyKey !== null}
                        onClick={() =>
                          setDecideFor({ row, action: 'reject' })
                        }
                      >
                        {t('rejectQuery')}
                      </Button>
                    </>
                  ) : null}
                  {(row.status === 'resolved' || row.status === 'rejected') && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyKey === `${row.id}:close`}
                      disabled={busyKey !== null}
                      onClick={() => void quickAction(row.id, 'close')}
                    >
                      {t('closeQuery')}
                    </Button>
                  )}
                  {row.status === 'in_review' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={busyKey === `${row.id}:reopen`}
                      disabled={busyKey !== null}
                      onClick={() => void quickAction(row.id, 'reopen')}
                    >
                      {t('reopenQuery')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </ListState>
      </Panel>

      {decideFor ? (
        <DecideDialog
          action={decideFor.action}
          onClose={() => setDecideFor(null)}
          onSubmit={async (note) => {
            await apiFetch(
              `/api/v1/finance/giving-queries/${decideFor.row.id}/decide`,
              {
                method: 'POST',
                json: {
                  action: decideFor.action,
                  resolutionNote: note,
                },
              },
            );
            push({
              tone: 'success',
              title: t('queryActionOk'),
              message: '',
            });
            setDecideFor(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function DecideDialog({
  action,
  onClose,
  onSubmit,
}: {
  action: 'resolve' | 'reject';
  onClose: () => void;
  onSubmit: (note: string) => Promise<void>;
}): React.ReactElement {
  const t = useTranslations('AdminFinance');
  const [note, setNote] = useState('');

  return (
    <FormDialog
      title={action === 'resolve' ? t('resolveQuery') : t('rejectQuery')}
      submitLabel={action === 'resolve' ? t('resolveQuery') : t('rejectQuery')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!note.trim()) e.note = t('resolutionNoteRequired');
        return e;
      }}
      onSubmit={async () => {
        await onSubmit(note.trim());
      }}
    >
      {(errors) => (
        <Field label={t('resolutionNoteLabel')} required error={errors.note}>
          <Textarea
            data-autofocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={4}
            placeholder={t('resolutionNotePlaceholder')}
          />
        </Field>
      )}
    </FormDialog>
  );
}
