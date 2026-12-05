'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  Panel,
  Select,
  StatusPill,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState, useRowAction } from '../../../_components/kit';
import { todayLocalIso } from '../../../_lib/errors';
import { formatDate, formatMoney } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';

interface FinancialAccount {
  id: string;
  code: string;
  name: string;
  currency: string;
}

interface ReconLine {
  id: string;
  journalId: string;
  entryNumber: string;
  journalDate: string;
  debitMinor: number;
  creditMinor: number;
  currency: string;
  memo: string | null;
  journalMemo: string | null;
  cleared: boolean;
}

interface Reconciliation {
  id: string;
  financialAccountId: string;
  statementDate: string;
  statementBalanceMinor: number;
  beginningBalanceMinor: number;
  currency: string;
  status: string;
  note: string | null;
  approvedAt?: string | null;
  clearedCount?: number;
  clearedNetMinor?: number;
  differenceMinor?: number;
  lines?: ReconLine[];
}

interface BankImportResult {
  id: string;
  rowCount: number;
  matchedCount: number;
  unmatchedCount: number;
  duplicateCount: number;
  liveBankFeed: false;
}

function faLabel(a: Pick<FinancialAccount, 'code' | 'name'> | undefined): string {
  return a ? `${a.code} · ${a.name}` : '—';
}

function toStatementMinor(value: string): number | null {
  const n = Number(value.replace(/,/g, '').trim());
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function ReconcilePanel({
  accounts,
  canWrite,
}: {
  accounts: FinancialAccount[];
  canWrite: boolean;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const { push } = useToast();
  const recons = useApiList<Reconciliation>(
    '/api/v1/account-reconciliations?limit=50',
  );
  const [starting, setStarting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Reconciliation | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { busyKey, run } = useRowAction();

  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const loadDetail = useCallback(async (id: string): Promise<void> => {
    setDetailLoading(true);
    try {
      const res = await apiFetch<Reconciliation>(
        `/api/v1/account-reconciliations/${id}`,
      );
      setDetail(res);
      setSelected(new Set((res.lines ?? []).filter((l) => l.cleared).map((l) => l.id)));
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : tf('couldNotLoadReconciliation'),
      });
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, [push, tf]);

  useEffect(() => {
    if (activeId) void loadDetail(activeId);
    else setDetail(null);
  }, [activeId, loadDetail]);

  const saveClears = async (): Promise<void> => {
    if (!activeId) return;
    const ok = await run(`${activeId}:clears`, () =>
      apiFetch(`/api/v1/account-reconciliations/${activeId}/clears`, {
        method: 'PUT',
        json: { journalLineIds: [...selected] },
      }),
      {
        success: tf('clearsSaved'),
        failure: tf('couldNotSaveClears'),
      },
    );
    if (ok) {
      void loadDetail(activeId);
      void recons.reload();
    }
  };

  const complete = async (): Promise<void> => {
    if (!activeId) return;
    // Persist clears first so difference matches UI.
    await apiFetch(`/api/v1/account-reconciliations/${activeId}/clears`, {
      method: 'PUT',
      json: { journalLineIds: [...selected] },
    });
    const ok = await run(`${activeId}:complete`, () =>
      apiFetch(`/api/v1/account-reconciliations/${activeId}/complete`, {
        method: 'POST',
      }),
      {
        success: tf('reconciliationCompleted'),
        failure: tf('couldNotCompleteReconciliation'),
      },
    );
    if (ok) {
      setActiveId(null);
      setDetail(null);
      void recons.reload();
    }
  };

  const cancel = async (): Promise<void> => {
    if (!activeId) return;
    const ok = await run(`${activeId}:cancel`, () =>
      apiFetch(`/api/v1/account-reconciliations/${activeId}/cancel`, {
        method: 'POST',
      }),
      {
        success: tf('reconciliationCancelled'),
        failure: tf('couldNotCancelReconciliation'),
      },
    );
    if (ok) {
      setActiveId(null);
      setDetail(null);
      void recons.reload();
    }
  };

  const approve = async (id: string): Promise<void> => {
    const ok = await run(`${id}:approve`, () =>
      apiFetch(`/api/v1/account-reconciliations/${id}/approve`, {
        method: 'POST',
      }),
      {
        success: tf('reconciliationApproved'),
        failure: tf('couldNotApproveReconciliation'),
      },
    );
    if (ok) void recons.reload();
  };

  const toggle = (lineId: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(lineId)) next.delete(lineId);
      else next.add(lineId);
      return next;
    });
  };

  const liveClearedNet = (detail?.lines ?? [])
    .filter((l) => selected.has(l.id))
    .reduce((s, l) => s + l.debitMinor - l.creditMinor, 0);
  const liveDifference =
    detail != null
      ? detail.beginningBalanceMinor + liveClearedNet - detail.statementBalanceMinor
      : 0;

  return (
    <>
      <Panel
        title={tf('reconciliations')}
        subtitle={
          recons.loading
            ? tf('loading')
            : tf('reconciliationsShown', { count: recons.items.length })
        }
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setImporting(true)}
              >
                {tf('importBankCsv')}
              </Button>
              <Button size="sm" iconLeft="plus" onClick={() => setStarting(true)}>
                {tf('startReconciliation')}
              </Button>
            </div>
          ) : null
        }
        flush
      >
        <ListState
          loading={recons.loading}
          error={recons.error}
          forbidden={recons.forbidden}
          isEmpty={recons.items.length === 0}
          onRetry={() => void recons.reload()}
          empty={{
            icon: 'book',
            title: tf('noReconciliationsYet'),
            description: tf('noReconciliationsBody'),
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('account')}</TH>
                  <TH>{tf('statementDate')}</TH>
                  <TH className="text-right">{tf('statementBalance')}</TH>
                  <TH className="text-right">{tf('difference')}</TH>
                  <TH>{tf('status')}</TH>
                  <TH className="w-28" />
                </TR>
              </THead>
              <TBody>
                {recons.items.map((r) => (
                  <TR key={r.id}>
                    <TD className="text-sm">
                      {faLabel(accountById.get(r.financialAccountId))}
                    </TD>
                    <TD className="text-sm">{formatDate(r.statementDate)}</TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(r.statementBalanceMinor, r.currency)}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(r.differenceMinor ?? 0, r.currency)}
                    </TD>
                    <TD>
                      <StatusPill
                        tone={
                          r.approvedAt
                            ? 'success'
                            : r.status === 'completed'
                              ? 'info'
                              : r.status === 'open'
                                ? 'pending'
                                : 'neutral'
                        }
                      >
                        {r.approvedAt
                          ? tf('statusApproved')
                          : r.status === 'open'
                            ? tf('statusOpen')
                            : r.status === 'completed'
                              ? tf('statusCompleted')
                              : r.status === 'cancelled'
                                ? tf('statusCancelled')
                                : r.status}
                      </StatusPill>
                    </TD>
                    <TD>
                      <div className="flex flex-wrap gap-2 justify-end">
                        {r.status === 'open' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setActiveId(r.id)}
                          >
                            {tf('continue')}
                          </Button>
                        ) : null}
                        {canWrite &&
                        r.status === 'completed' &&
                        !r.approvedAt ? (
                          <Button
                            size="sm"
                            loading={busyKey === `${r.id}:approve`}
                            disabled={busyKey !== null}
                            onClick={() => void approve(r.id)}
                          >
                            {tf('approveReconciliation')}
                          </Button>
                        ) : null}
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </ListState>
      </Panel>

      {activeId && detail ? (
        <Panel
          title={tf('reconcileWorkspace')}
          subtitle={faLabel(accountById.get(detail.financialAccountId))}
          actions={
            canWrite ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busyKey === `${activeId}:clears`}
                  disabled={busyKey !== null}
                  onClick={() => void saveClears()}
                >
                  {tf('saveClears')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busyKey === `${activeId}:cancel`}
                  disabled={busyKey !== null}
                  onClick={() => void cancel()}
                >
                  {tf('cancelReconciliation')}
                </Button>
                <Button
                  size="sm"
                  loading={busyKey === `${activeId}:complete`}
                  disabled={busyKey !== null || liveDifference !== 0}
                  title={
                    liveDifference !== 0
                      ? tf('completeWhenBalanced')
                      : undefined
                  }
                  onClick={() => void complete()}
                >
                  {tf('completeReconciliation')}
                </Button>
              </div>
            ) : null
          }
        >
          {detailLoading ? (
            <p className="text-sm text-muted-foreground">{tf('loading')}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-4 text-sm">
                <div>
                  <div className="text-muted-foreground">{tf('beginningBalance')}</div>
                  <div className="tabular-nums font-medium">
                    {formatMoney(detail.beginningBalanceMinor, detail.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{tf('clearedNet')}</div>
                  <div className="tabular-nums font-medium">
                    {formatMoney(liveClearedNet, detail.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{tf('statementBalance')}</div>
                  <div className="tabular-nums font-medium">
                    {formatMoney(detail.statementBalanceMinor, detail.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{tf('difference')}</div>
                  <div
                    className={`tabular-nums font-medium ${
                      liveDifference === 0
                        ? 'text-[color:var(--success-ink)]'
                        : 'text-[color:var(--warning-ink)]'
                    }`}
                  >
                    {formatMoney(liveDifference, detail.currency)}
                  </div>
                </div>
              </div>

              <TableWrap>
                <Table>
                  <THead>
                    <TR noHover>
                      <TH className="w-10" />
                      <TH>{tf('date')}</TH>
                      <TH>{tf('entry')}</TH>
                      <TH className="text-right">{tf('debit')}</TH>
                      <TH className="text-right">{tf('credit')}</TH>
                      <TH>{tf('memo')}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {(detail.lines ?? []).map((l) => (
                      <TR key={l.id}>
                        <TD>
                          <input
                            type="checkbox"
                            checked={selected.has(l.id)}
                            disabled={!canWrite}
                            onChange={() => toggle(l.id)}
                            aria-label={tf('clearLineAria', { entry: l.entryNumber })}
                          />
                        </TD>
                        <TD className="text-sm">{formatDate(l.journalDate)}</TD>
                        <TD className="text-sm font-medium">{l.entryNumber}</TD>
                        <TD className="text-right tabular-nums">
                          {l.debitMinor ? formatMoney(l.debitMinor, l.currency) : '—'}
                        </TD>
                        <TD className="text-right tabular-nums">
                          {l.creditMinor
                            ? formatMoney(l.creditMinor, l.currency)
                            : '—'}
                        </TD>
                        <TD className="text-sm text-muted-foreground">
                          {l.memo ?? l.journalMemo ?? '—'}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </div>
          )}
        </Panel>
      ) : null}

      {starting ? (
        <StartReconciliationDialog
          accounts={accounts}
          onClose={() => setStarting(false)}
          onCreated={(id) => {
            setStarting(false);
            setActiveId(id);
            void recons.reload();
          }}
        />
      ) : null}

      {importing ? (
        <ImportBankCsvDialog
          accounts={accounts}
          reconciliations={recons.items.filter((r) => r.status === 'open')}
          onClose={() => setImporting(false)}
          onImported={() => {
            setImporting(false);
            void recons.reload();
          }}
        />
      ) : null}
    </>
  );
}

function ImportBankCsvDialog({
  accounts,
  reconciliations,
  onClose,
  onImported,
}: {
  accounts: FinancialAccount[];
  reconciliations: Reconciliation[];
  onClose: () => void;
  onImported: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const { push } = useToast();
  const [financialAccountId, setFinancialAccountId] = useState(accounts[0]?.id ?? '');
  const [reconciliationId, setReconciliationId] = useState('');
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');

  const scopedRecons = reconciliations.filter(
    (r) => r.financialAccountId === financialAccountId,
  );

  return (
    <FormDialog
      title={tf('importBankCsvTitle')}
      description={tf('importBankCsvDesc')}
      submitLabel={tf('importBankCsv')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!financialAccountId) e.financialAccountId = tf('chooseAccount');
        if (!csvText.trim()) e.csvText = tf('pasteBankCsv');
        return e;
      }}
      onSubmit={async () => {
        const result = await apiFetch<BankImportResult>(
          '/api/v1/bank-statement-imports',
          {
            method: 'POST',
            json: {
              financialAccountId,
              csvText,
              ...(fileName.trim() ? { fileName: fileName.trim() } : {}),
              ...(reconciliationId ? { reconciliationId } : {}),
            },
          },
        );
        push({
          tone: 'success',
          message: tf('bankCsvImported', {
            matched: result.matchedCount,
            unmatched: result.unmatchedCount,
            duplicates: result.duplicateCount,
          }),
        });
        onImported();
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-4">
          <Field label={tf('account')} error={errors.financialAccountId}>
            <Select
              value={financialAccountId}
              onChange={(e) => {
                setFinancialAccountId(e.target.value);
                setReconciliationId('');
              }}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {faLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('linkOpenReconciliation')} hint={tf('linkOpenReconciliationHint')}>
            <Select
              value={reconciliationId}
              onChange={(e) => setReconciliationId(e.target.value)}
            >
              <option value="">{tf('notLinked')}</option>
              {scopedRecons.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatDate(r.statementDate)} ·{' '}
                  {formatMoney(r.statementBalanceMinor, r.currency)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('csvFileName')}>
            <Input
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="statement.csv"
            />
          </Field>
          <Field label={tf('csvContents')} required error={errors.csvText}>
            <Textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={8}
              placeholder={'Date,Amount,Description,Reference\n2026-03-01,1500.00,Deposit,REF1'}
            />
          </Field>
          <Field label={tf('orUploadCsv')}>
            <Input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setFileName(file.name);
                const reader = new FileReader();
                reader.onload = () => {
                  setCsvText(String(reader.result ?? ''));
                };
                reader.readAsText(file);
              }}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}

function StartReconciliationDialog({
  accounts,
  onClose,
  onCreated,
}: {
  accounts: FinancialAccount[];
  onClose: () => void;
  onCreated: (id: string) => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [financialAccountId, setFinancialAccountId] = useState(accounts[0]?.id ?? '');
  const [statementDate, setStatementDate] = useState(todayLocalIso);
  const [balance, setBalance] = useState('');
  const [note, setNote] = useState('');

  return (
    <FormDialog
      title={tf('startReconciliationTitle')}
      description={tf('startReconciliationDesc')}
      submitLabel={tf('startReconciliation')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!financialAccountId) e.financialAccountId = tf('chooseAccount');
        if (!statementDate) e.statementDate = tf('chooseDate');
        if (toStatementMinor(balance) === null) {
          e.statementBalanceMinor = tf('enterStatementBalance');
        }
        return e;
      }}
      onSubmit={async () => {
        const created = await apiFetch<Reconciliation>(
          '/api/v1/account-reconciliations',
          {
            method: 'POST',
            json: {
              financialAccountId,
              statementDate,
              statementBalanceMinor: toStatementMinor(balance),
              ...(note.trim() ? { note: note.trim() } : {}),
            },
          },
        );
        onCreated(created.id);
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-4">
          <Field label={tf('account')} error={errors.financialAccountId}>
            <Select
              value={financialAccountId}
              onChange={(e) => setFinancialAccountId(e.target.value)}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {faLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('statementDate')} error={errors.statementDate}>
            <Input
              type="date"
              value={statementDate}
              onChange={(e) => setStatementDate(e.target.value)}
            />
          </Field>
          <Field
            label={tf('statementBalanceMajor')}
            error={errors.statementBalanceMinor}
          >
            <Input
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label={tf('memo')}>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
