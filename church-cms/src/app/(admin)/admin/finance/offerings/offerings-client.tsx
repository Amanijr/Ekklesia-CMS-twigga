'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  apiFetch,
  ApiError,
  useLoadEffect,
  useRole,
  useSession,
} from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Badge,
  Button,
  cn,
  Dialog,
  DialogFooter,
  EmptyState,
  Field,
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
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import type { Fund, Offering } from '../../../_lib/api-types';
import {
  EvidencePreview,
  LifecycleStepper,
  notifyWorkflowChanged,
} from '../../../_components/approval-lifecycle';
import { errorMessage } from '../../../_lib/errors';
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
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { push } = useToast();
  const { user } = useSession();
  const { can } = useRole();
  const canWrite = can('offerings:write');
  const canVerify = can('offerings:verify');
  const canSeePerson = can('people:read_restricted');

  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingOffering, setEditingOffering] = useState<Offering | null>(null);
  const [inspectingOffering, setInspectingOffering] = useState<Offering | null>(null);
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

  const postOffering = async (offering: Offering): Promise<void> => {
    if (actionId) return;
    setActionId(offering.id);
    try {
      await apiFetch<Offering>(`/api/v1/offerings/${offering.id}/post`, {
        method: 'POST',
      });
      notifyWorkflowChanged();
      push({
        tone: 'success',
        title: tf('offeringPosted'),
        message: formatMoney(offering.amountMinor, offering.currency),
      });
      void load();
      if (summaryDate) void loadSummary(summaryDate);
    } catch (err) {
      push({
        tone: 'danger',
        title: tf('couldNotUpdateOffering'),
        message: errorMessage(err, tf('somethingWrong')),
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
                  <TH className="text-right">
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{formatMoney(o.amountMinor, o.currency)}</span>
                          {o.attachmentMediaId ? (
                            <button
                              type="button"
                              onClick={() => setInspectingOffering(o)}
                              className="inline-flex items-center gap-1 rounded-full bg-[color:var(--success-soft)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--success-ink)] hover:opacity-85"
                            >
                              <Icon name="paperclip" size={11} />
                              <span>{tl('viewProof')}</span>
                            </button>
                          ) : o.status === 'recorded' ? (
                            <Badge tone="gold">{tl('evidenceMissingBadge')}</Badge>
                          ) : null}
                        </div>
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
                      <TD className="max-w-xs text-sm text-muted-foreground">
                        <div className="truncate">
                          {o.note ?? o.reference ?? '—'}
                        </div>
                        {o.status === 'rejected' && o.rejectionReason ? (
                          <div className="mt-1 rounded border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)]/50 px-2 py-1 text-xs text-[color:var(--danger-ink)]">
                            {o.rejectionReason}
                          </div>
                        ) : o.verificationNote ? (
                          <div className="mt-0.5 truncate text-xs text-[color:var(--success-ink)]">
                            {tl('stewardVerifiedNote', {
                              note: o.verificationNote,
                            })}
                          </div>
                        ) : null}
                      </TD>
                      <TD className="text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {canVerify && o.status === 'recorded' ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={actionId !== null}
                              onClick={() => setInspectingOffering(o)}
                            >
                              {tl('verifyOfferingAction')}
                            </Button>
                          ) : null}
                          {canWrite &&
                          (o.status === 'recorded' || o.status === 'rejected') ? (
                            <Button
                              variant={
                                o.status === 'rejected' ? 'primary' : 'ghost'
                              }
                              size="sm"
                              disabled={actionId !== null}
                              onClick={() => setEditingOffering(o)}
                            >
                              {o.status === 'rejected'
                                ? tl('editResubmitOffering')
                                : tl('editOffering')}
                            </Button>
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
                                void postOffering(o);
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
          open={createOpen || editingOffering !== null}
          initialOffering={editingOffering}
          funds={funds}
          onClose={() => {
            setCreateOpen(false);
            setEditingOffering(null);
          }}
          onCreated={(o, wasResubmitted) => {
            push({
              tone: 'success',
              title: editingOffering
                ? wasResubmitted
                  ? tl('offeringResubmitted')
                  : tl('offeringUpdated')
                : tf('offeringRecorded'),
              message: formatMoney(o.amountMinor, o.currency),
            });
            setCreateOpen(false);
            setEditingOffering(null);
            void load();
            if (summaryDate) void loadSummary(summaryDate);
          }}
        />
      ) : null}

      {inspectingOffering ? (
        <VerifyOfferingDialog
          offering={inspectingOffering}
          fundName={
            inspectingOffering.fundId
              ? fundMap[inspectingOffering.fundId]?.name ?? null
              : null
          }
          canVerify={canVerify}
          currentUserId={user?.id ?? null}
          onClose={() => setInspectingOffering(null)}
          onDone={(kind) => {
            notifyWorkflowChanged();
            push({
              tone: kind === 'verify' ? 'success' : 'warning',
              title:
                kind === 'verify'
                  ? tf('offeringVerified')
                  : tf('offeringRejected'),
              message: formatMoney(
                inspectingOffering.amountMinor,
                inspectingOffering.currency,
              ),
            });
            setInspectingOffering(null);
            void load();
            if (summaryDate) void loadSummary(summaryDate);
          }}
        />
      ) : null}
    </div>
  );
}

function VerifyOfferingDialog({
  offering,
  fundName,
  canVerify,
  currentUserId,
  onClose,
  onDone,
}: {
  offering: Offering;
  fundName: string | null;
  canVerify: boolean;
  currentUserId: string | null;
  onClose: () => void;
  onDone: (kind: 'verify' | 'reject') => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { push } = useToast();

  const [mode, setMode] = useState<'verify' | 'reject'>('verify');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isOwn =
    Boolean(currentUserId) &&
    Boolean(offering.createdBy) &&
    offering.createdBy === currentUserId;
  const canAct = canVerify && offering.status === 'recorded' && !isOwn;

  const submit = async (): Promise<void> => {
    if (submitting || !canAct) return;
    if (mode === 'reject' && !note.trim()) {
      setNoteError(tl('decisionNoteRequiredError'));
      return;
    }
    setNoteError(null);
    setSubmitting(true);
    try {
      if (mode === 'verify') {
        await apiFetch(`/api/v1/offerings/${offering.id}/verify`, {
          method: 'POST',
          json: note.trim() ? { note: note.trim() } : {},
        });
      } else {
        await apiFetch(`/api/v1/offerings/${offering.id}/reject`, {
          method: 'POST',
          json: { reason: note.trim() },
        });
      }
      onDone(mode);
    } catch (err) {
      push({
        tone: 'danger',
        title: tf('couldNotUpdateOffering'),
        message: errorMessage(err, tf('somethingWrong')),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={tl('verifyOfferingTitle')}
      description={tl('verifyOfferingDesc')}
      size="lg"
      footer={
        <DialogFooter>
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            {tc('close')}
          </Button>
          {canAct ? (
            <Button
              variant={mode === 'reject' ? 'destructive' : 'primary'}
              loading={submitting}
              onClick={() => void submit()}
            >
              {mode === 'verify'
                ? tl('confirmVerify')
                : tl('confirmReturnOffering')}
            </Button>
          ) : null}
        </DialogFooter>
      }
    >
      <div className="flex flex-col gap-5">
        <LifecycleStepper
          variant="offering"
          status={offering.status}
          feedback={
            offering.rejectionReason
              ? {
                  kind: 'rejected',
                  actorName: offering.rejectedByName,
                  actedAt: offering.rejectedAt,
                  note: offering.rejectionReason,
                }
              : offering.verificationNote
                ? {
                    kind: 'verified',
                    actorName: offering.verifiedByName,
                    actedAt: offering.verifiedAt,
                    note: offering.verificationNote,
                  }
                : null
          }
        />

        <div className="rounded-xl border border-border bg-surface-muted/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {formatDate(offering.serviceDate)}
                {fundName ? ` · ${fundName}` : ''}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {offering.paymentMethod
                  ? tf(`payment_${offering.paymentMethod}` as 'payment_cash')
                  : '—'}
                {offering.reference ? ` · ${offering.reference}` : ''}
              </p>
              {offering.recordedByName ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {tl('recordedByLabel', { name: offering.recordedByName })}
                </p>
              ) : null}
              {offering.note ? (
                <p className="mt-2 text-xs text-foreground/80">
                  “{offering.note}”
                </p>
              ) : null}
            </div>
            <p className="text-lg font-bold tabular-nums text-foreground">
              {formatMoney(offering.amountMinor, offering.currency)}
            </p>
          </div>
        </div>

        <EvidencePreview
          mediaId={offering.attachmentMediaId ?? null}
          showMissingCallout={offering.status === 'recorded'}
        />

        {offering.status === 'recorded' && isOwn ? (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
            <Icon name="shield" size={15} className="mt-0.5 shrink-0" />
            <span>{tl('sodVerifyBanner')}</span>
          </div>
        ) : null}

        {canAct ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMode('verify');
                  setNoteError(null);
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                  mode === 'verify'
                    ? 'border-brand-gold bg-brand-gold text-brand-charcoal'
                    : 'border-border bg-surface hover:bg-surface-muted',
                )}
              >
                <Icon name="check" size={14} />
                <span>{tl('confirmVerify')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reject');
                  setNoteError(null);
                }}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                  mode === 'reject'
                    ? 'border-[color:var(--danger-ink)] bg-[color:var(--danger-soft)] text-[color:var(--danger-ink)]'
                    : 'border-border bg-surface hover:bg-surface-muted',
                )}
              >
                <Icon name="edit" size={14} />
                <span>{tl('returnForCorrection')}</span>
              </button>
            </div>

            <Field
              label={
                mode === 'verify'
                  ? tl('verificationNoteLabel')
                  : tl('rejectionReasonLabel')
              }
              required={mode === 'reject'}
              error={noteError ?? undefined}
            >
              <Textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (noteError) setNoteError(null);
                }}
                placeholder={
                  mode === 'verify'
                    ? tl('verificationNotePlaceholder')
                    : tl('rejectionReasonPlaceholder')
                }
              />
            </Field>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
