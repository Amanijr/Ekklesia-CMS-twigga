'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Panel,
  Skeleton,
  useToast,
} from '@/app/_ekklesia/ui';
import { formatMoney } from '../_shared/formatters';

type StatementTotal = {
  currency: string;
  totalMinor: number;
  count: number;
};

type StatementLine = {
  date: string;
  kind: string;
  label: string;
  amountMinor: number;
  currency: string;
};

type StatementPreview = {
  periodFrom: string;
  periodTo: string;
  memberDisplayName: string;
  memberCode: string | null;
  churchName: string;
  lineCount: number;
  lines: StatementLine[];
  totals: StatementTotal[];
};

type StatementSummary = {
  id: string;
  periodFrom: string;
  periodTo: string;
  lineCount: number;
  totals: StatementTotal[];
  generatedAt: string;
};

function yearStart(year: number): string {
  return `${year}-01-01`;
}

function yearEnd(year: number): string {
  return `${year}-12-31`;
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StatementsPanel(): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const { push } = useToast();
  const currentYear = new Date().getUTCFullYear();
  const [from, setFrom] = useState(yearStart(currentYear));
  const [to, setTo] = useState(
    currentYear === 2026 ? yearEnd(2026) : todayYmd(),
  );
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [history, setHistory] = useState<StatementSummary[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiFetch<StatementSummary[] | { data: StatementSummary[] }>(
        '/api/v1/member/giving/statements?limit=20',
      );
      const list = Array.isArray(res) ? res : (res.data ?? []);
      setHistory(list);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const runPreview = async (): Promise<void> => {
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await apiFetch<StatementPreview>(
        `/api/v1/member/giving/statements/preview?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      setPreview(res);
    } catch (e) {
      setPreview(null);
      setError(e instanceof ApiError ? e.message : t('connection'));
    } finally {
      setLoadingPreview(false);
    }
  };

  const generate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const created = await apiFetch<StatementSummary & { id: string }>(
        '/api/v1/member/giving/statements',
        { method: 'POST', json: { from, to } },
      );
      push({
        tone: 'success',
        title: t('statementGenerated'),
        message: t('statementGeneratedDetail'),
      });
      await loadHistory();
      await downloadPdf(created.id);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('connection'));
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async (id: string): Promise<void> => {
    try {
      const res = await apiFetch<Response>(
        `/api/v1/member/giving/statements/${id}/pdf`,
        { rawResponse: true },
      );
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `giving-statement-${id}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      push({
        tone: 'danger',
        title: t('statementDownloadFailed'),
        message: e instanceof ApiError ? e.message : t('connection'),
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Panel title={t('statementsTitle')} subtitle={t('statementsSubtitle')}>
        <p className="mb-4 text-xs text-muted-foreground">
          {t('statementsDisclaimer')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('statementFrom')}>
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label={t('statementTo')}>
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={loadingPreview}
            disabled={busy}
            onClick={() => void runPreview()}
          >
            {t('previewStatement')}
          </Button>
          <Button
            size="sm"
            loading={busy}
            disabled={loadingPreview}
            onClick={() => void generate()}
          >
            {t('generateStatementPdf')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || loadingPreview}
            onClick={() => {
              setFrom(yearStart(2026));
              setTo(yearEnd(2026));
            }}
          >
            {t('useYear2026')}
          </Button>
        </div>
        {error ? (
          <p className="mt-3 text-sm text-[color:var(--danger-ink)]">{error}</p>
        ) : null}
      </Panel>

      {loadingPreview ? (
        <Skeleton size="block" className="h-40 w-full" radius="md" />
      ) : preview ? (
        <Panel
          title={t('statementPreview')}
          subtitle={t('statementPreviewPeriod', {
            from: preview.periodFrom,
            to: preview.periodTo,
          })}
        >
          {preview.lineCount === 0 ? (
            <EmptyState
              icon="file"
              tone="gold"
              title={t('statementEmpty')}
              description={t('statementEmptyBody')}
            />
          ) : (
            <>
              <ul className="flex flex-col divide-y divide-border">
                {preview.lines.slice(0, 40).map((line) => (
                  <li
                    key={`${line.date}-${line.label}-${line.amountMinor}-${line.currency}`}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        {line.label}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {line.date} · {line.kind.replace('_', ' ')}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm tabular-nums text-foreground">
                      {formatMoney(line.amountMinor, line.currency)}
                    </p>
                  </li>
                ))}
              </ul>
              {preview.lineCount > 40 ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('statementPreviewTruncated', { count: preview.lineCount })}
                </p>
              ) : null}
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {t('statementTotals')}
                </p>
                <ul className="mt-1 flex flex-col gap-1">
                  {preview.totals.map((tot) => (
                    <li
                      key={tot.currency}
                      className="text-sm tabular-nums text-foreground"
                    >
                      {formatMoney(tot.totalMinor, tot.currency)} ·{' '}
                      {t('statementGiftCount', { count: tot.count })}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </Panel>
      ) : null}

      <Panel title={t('statementHistory')} subtitle={t('statementHistorySubtitle')}>
        {loadingHistory ? (
          <Skeleton size="block" className="h-24 w-full" radius="md" />
        ) : history.length === 0 ? (
          <EmptyState
            icon="file"
            tone="gold"
            title={t('noStatementsYet')}
            description={t('noStatementsYetBody')}
          />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {history.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {row.periodFrom} → {row.periodTo}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t('statementHistoryMeta', {
                      count: row.lineCount,
                      when: row.generatedAt.slice(0, 10),
                    })}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void downloadPdf(row.id)}
                >
                  {t('downloadPdf')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
