'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  apiFetch,
  useLoadEffect,
  useRole,
  useSession,
} from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Badge,
  Button,
  buttonClassName,
  cn,
  Dialog,
  DialogFooter,
  Field,
  PageHeader,
  Panel,
  StatusPill,
  Tab,
  TabList,
  Table,
  TableWrap,
  Tabs,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import {
  EvidencePreview,
  LifecycleStepper,
  notifyWorkflowChanged,
} from '../../_components/approval-lifecycle';
import { ListState, useRowAction } from '../../_components/kit';
import { errorMessage } from '../../_lib/errors';
import { isFinanceWorkspace } from '../../_lib/finance-workspace';
import { formatDate, formatMoney, titleCase } from '../../_lib/format';
import { asList } from '../../_lib/list';
import { useApiList } from '../../_lib/use-api-list';

interface ApprovalActionItem {
  id: string;
  step: number;
  action: 'submit' | 'approve' | 'request_changes' | 'reject' | 'cancel' | string;
  actorUserId: string;
  actorName: string | null;
  note: string | null;
  actedAt: string;
}

interface ApprovalSubjectSummary {
  title: string;
  subtitle: string | null;
  amountMinor: number | null;
  currency: string | null;
  status: string | null;
  attachmentMediaId: string | null;
  missingAttachment: boolean;
  href: string | null;
}

interface ApprovalRequestItem {
  id: string;
  subjectType:
    | 'expense'
    | 'announcement'
    | 'appointment_request'
    | 'budget'
    | 'pastoral_content'
    | 'project';
  subjectId: string;
  requestedByUserId: string | null;
  requestedByName: string | null;
  submissionNote: string | null;
  attachmentMediaId: string | null;
  status: 'pending' | 'changes_requested' | 'approved' | 'rejected' | 'cancelled';
  currentStep: number;
  canCurrentUserDecide: boolean;
  subjectSummary: ApprovalSubjectSummary | null;
  actions: ApprovalActionItem[];
  createdAt: string;
}

interface PulseQueues {
  approvalRequests?: number;
  participationRequests?: number;
  membershipApplications?: number;
  announcementsPending?: number;
}

interface QueueCounts {
  membershipApplications: number | null;
  unitJoins: number | null;
  appointmentRequests: number | null;
  corrections: number | null;
  absences: number | null;
  carePending: number | null;
  aidFinance: number | null;
}

const STATUSES = [
  'pending',
  'changes_requested',
  'approved',
  'rejected',
  'cancelled',
] as const;
type Status = (typeof STATUSES)[number];
type Scope = 'decide' | 'mine' | 'all';

const TONE = {
  pending: 'pending',
  changes_requested: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
} as const;

const EMPTY_QUEUES: QueueCounts = {
  membershipApplications: null,
  unitJoins: null,
  appointmentRequests: null,
  corrections: null,
  absences: null,
  carePending: null,
  aidFinance: null,
};

const APPROVER_PERMS = [
  'disbursements:approve',
  'budgets:approve',
  'partnerships:approve',
  'announcements:publish',
  'appointments:write',
] as const;

export function ApprovalsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const ta = useTranslations('AdminApprovals');
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { push } = useToast();
  const { user, session } = useSession();
  const { can, hasAnyRole } = useRole();
  const permissions = useMemo(
    () => session?.permissions ?? [],
    [session?.permissions],
  );

  const financeOnly = useMemo(
    () => isFinanceWorkspace(permissions),
    [permissions],
  );
  const canDecideAnything = useMemo(
    () => APPROVER_PERMS.some((perm) => can(perm)),
    [can],
  );

  const [scope, setScope] = useState<Scope>(() =>
    canDecideAnything ? 'decide' : 'mine',
  );
  const [didSyncDefaultScope, setDidSyncDefaultScope] = useState(false);
  if (!didSyncDefaultScope && permissions.length > 0) {
    setDidSyncDefaultScope(true);
    if (!canDecideAnything && scope === 'decide') {
      setScope('mine');
    }
  }

  const [status, setStatus] = useState<Status>('pending');
  const [inspecting, setInspecting] = useState<ApprovalRequestItem | null>(null);
  const [queues, setQueues] = useState<QueueCounts>(EMPTY_QUEUES);
  const { busyKey, run } = useRowAction();

  const queryUrl = `/api/v1/approval-requests?status=${status}${
    scope === 'mine' ? '&mine=true' : ''
  }&limit=100`;
  const approvals = useApiList<ApprovalRequestItem>(queryUrl);

  const isPastoralAudience = hasAnyRole(
    'senior_pastor',
    'pastoral_leadership',
    'pastor',
    'church_administrator',
  );

  // Support deep links (?scope=mine & ?inspect=<id>) from AdminNotificationBell.
  const applyDeepLink = useCallback(async (): Promise<void> => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const scopeParam = params.get('scope');
    if (scopeParam === 'mine' || scopeParam === 'all' || scopeParam === 'decide') {
      setScope(scopeParam);
    }
    const inspectId = params.get('inspect');
    if (inspectId) {
      try {
        const detail = await apiFetch<ApprovalRequestItem>(
          `/api/v1/approval-requests/${encodeURIComponent(inspectId)}`,
        );
        setInspecting(detail);
      } catch {
        // Ignore invalid/forbidden deep link.
      }
    }
  }, []);
  useLoadEffect(applyDeepLink);

  const loadQueues = useCallback(async (): Promise<void> => {
    if (financeOnly) {
      try {
        const careRes = await apiFetch<{ awaitingFinance?: number }>(
          '/api/v1/pastoral/service-requests?counts=1',
        );
        setQueues({
          ...EMPTY_QUEUES,
          aidFinance: careRes.awaitingFinance ?? 0,
        });
      } catch {
        setQueues(EMPTY_QUEUES);
      }
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const results = await Promise.allSettled([
      apiFetch<{ data: { openApprovalQueues?: PulseQueues } }>(
        '/api/v1/reports/R-SP-01',
      ),
      apiFetch<{ data: unknown[] }>(
        '/api/v1/appointment-requests?status=pending&limit=100',
      ),
      apiFetch<{ data: unknown[] }>(
        '/api/v1/attendance/correction-requests?status=pending&limit=50',
      ),
      apiFetch<{ data: unknown[] }>(
        `/api/v1/absence-notices?from=${today}&to=${today}&limit=100`,
      ),
      apiFetch<{
        pending?: number;
        pendingDepartment?: number;
        awaitingFinance?: number;
      }>('/api/v1/pastoral/service-requests?counts=1'),
    ]);

    const next: QueueCounts = { ...EMPTY_QUEUES };
    const [pulseRes, apptRes, corrRes, absRes, careRes] = results;

    if (pulseRes.status === 'fulfilled') {
      const q = pulseRes.value.data?.openApprovalQueues;
      next.membershipApplications = q?.membershipApplications ?? 0;
      next.unitJoins = q?.participationRequests ?? 0;
    }
    if (apptRes.status === 'fulfilled') {
      next.appointmentRequests = asList(apptRes.value).length;
    }
    if (corrRes.status === 'fulfilled') {
      next.corrections = asList(corrRes.value).length;
    }
    if (absRes.status === 'fulfilled') {
      next.absences = asList(absRes.value).length;
    }
    if (careRes.status === 'fulfilled') {
      next.carePending =
        (careRes.value.pending ?? 0) + (careRes.value.pendingDepartment ?? 0);
      next.aidFinance = careRes.value.awaitingFinance ?? 0;
    }
    setQueues(next);
  }, [financeOnly]);
  useLoadEffect(loadQueues);

  const visibleItems = useMemo(() => {
    let rows = approvals.items;
    if (financeOnly) {
      rows = rows.filter(
        (r) =>
          r.subjectType === 'expense' ||
          r.subjectType === 'budget' ||
          r.subjectType === 'project',
      );
    }
    if (scope === 'decide' && status === 'pending') {
      return rows.filter((r) => r.canCurrentUserDecide);
    }
    return rows;
  }, [approvals.items, financeOnly, scope, status]);

  const decide = async (
    approval: ApprovalRequestItem,
    action: 'approve' | 'request_changes' | 'reject',
    note?: string,
  ): Promise<void> => {
    await apiFetch(`/api/v1/approval-requests/${approval.id}/decision`, {
      method: 'POST',
      json: { action, ...(note ? { note } : {}) },
    });
    notifyWorkflowChanged();
    void approvals.reload();
  };

  const withdraw = async (approval: ApprovalRequestItem): Promise<void> => {
    await apiFetch(`/api/v1/approval-requests/${approval.id}/cancel`, {
      method: 'POST',
      json: {},
    });
    notifyWorkflowChanged();
    void approvals.reload();
  };

  const statusLabel = (s: Status): string =>
    s === 'changes_requested' ? tl('statusChangesRequested') : titleCase(s);

  const allQueueLinks: Array<{
    key: keyof QueueCounts;
    href: string;
    label: string;
    financeVisible?: boolean;
  }> = [
    {
      key: 'membershipApplications',
      href: '/admin/memberships/applications',
      label: ta('queueMembership'),
    },
    {
      key: 'unitJoins',
      href: '/admin/ministries',
      label: ta('queueUnitJoins'),
    },
    {
      key: 'appointmentRequests',
      href: '/admin/leadership/requests',
      label: ta('queueAppointments'),
    },
    {
      key: 'corrections',
      href: '/admin/attendance#corrections-inbox',
      label: ta('queueCorrections'),
    },
    {
      key: 'absences',
      href: '/admin/attendance/absences',
      label: ta('queueAbsences'),
    },
    {
      key: 'carePending',
      href: '/admin/care',
      label: ta('queueCare'),
    },
    {
      key: 'aidFinance',
      href: '/admin/finance/aid',
      label: ta('queueAidFinance'),
      financeVisible: true,
    },
  ];

  const queueLinks = financeOnly
    ? allQueueLinks.filter((q) => q.financeVisible)
    : allQueueLinks;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('approvals')}
        lede={
          financeOnly
            ? ta('ledeFinance')
            : isPastoralAudience
              ? ta('ledePastoral')
              : ta('ledeGeneral')
        }
      />

      {queueLinks.length > 0 ? (
        <Panel title={ta('queuesTitle')} subtitle={ta('queuesSubtitle')}>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {queueLinks.map((q) => {
              const count = queues[q.key];
              return (
                <li key={q.key}>
                  <Link
                    href={q.href}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm transition-colors hover:border-foreground/15 hover:bg-surface-muted/50 focus-ring"
                  >
                    <span className="font-medium text-foreground">{q.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {count === null ? '—' : count}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1"
        >
          {canDecideAnything ? (
            <button
              type="button"
              onClick={() => setScope('decide')}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                scope === 'decide'
                  ? 'bg-brand-gold text-brand-charcoal'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tl('scopeNeedsMyDecision')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setScope('mine')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              scope === 'mine'
                ? 'bg-brand-gold text-brand-charcoal'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tl('scopeMySubmissions')}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
              scope === 'all'
                ? 'bg-brand-gold text-brand-charcoal'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tl('scopeAll')}
          </button>
        </div>

        <Tabs value={status} onValueChange={(v) => setStatus(v as Status)}>
          <TabList aria-label={ta('statusAria')}>
            {STATUSES.map((s) => (
              <Tab key={s} value={s}>
                {statusLabel(s)}
              </Tab>
            ))}
          </TabList>
        </Tabs>
      </div>

      <Panel
        title={ta('statusRequests', { status: statusLabel(status) })}
        subtitle={
          approvals.loading
            ? tc('loading')
            : tc('shownCount', { count: visibleItems.length })
        }
        flush
      >
        <ListState
          loading={approvals.loading}
          error={approvals.error}
          forbidden={approvals.forbidden}
          isEmpty={visibleItems.length === 0}
          onRetry={() => void approvals.reload()}
          empty={{
            icon: 'check-circle',
            title:
              status === 'pending'
                ? ta('nothingWaiting')
                : ta('noStatusRequests', { status: statusLabel(status) }),
            description:
              status === 'pending' ? ta('nothingWaitingBody') : undefined,
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{ta('request')}</TH>
                  <TH>{ta('type')}</TH>
                  <TH>{ta('submitted')}</TH>
                  <TH>{ta('status')}</TH>
                  <TH className="text-right">{ta('decision')}</TH>
                </TR>
              </THead>
              <TBody>
                {visibleItems.map((a) => {
                  const summary = a.subjectSummary;
                  const isOwn =
                    Boolean(user?.id) &&
                    a.requestedByUserId !== null &&
                    a.requestedByUserId === user?.id;
                  const evidenceId =
                    a.attachmentMediaId ?? summary?.attachmentMediaId ?? null;
                  const lastNote =
                    a.actions.length > 0
                      ? a.actions[a.actions.length - 1]?.note
                      : null;

                  return (
                    <TR key={a.id}>
                      <TD>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspecting(a)}
                            className="text-left font-medium text-foreground hover:underline"
                          >
                            {summary?.title ??
                              ta('subjectRequest', {
                                type: titleCase(a.subjectType),
                              })}
                          </button>
                          {summary?.amountMinor != null ? (
                            <span className="text-xs font-semibold tabular-nums text-foreground">
                              {formatMoney(
                                summary.amountMinor,
                                summary.currency ?? 'TZS',
                              )}
                            </span>
                          ) : null}
                          {evidenceId ? (
                            <Badge tone="success">
                              <Icon name="paperclip" size={11} />
                              {tl('evidenceAttached')}
                            </Badge>
                          ) : summary?.missingAttachment ? (
                            <Badge tone="gold">{tl('evidenceMissingBadge')}</Badge>
                          ) : null}
                        </div>

                        {summary?.subtitle ? (
                          <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {summary.subtitle}
                          </div>
                        ) : null}

                        {a.submissionNote ? (
                          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                            “{a.submissionNote}”
                          </p>
                        ) : null}

                        {lastNote && a.status !== 'pending' ? (
                          <p className="mt-1 line-clamp-1 text-xs text-foreground/80">
                            {tl('reviewerFeedbackTitle')}: {lastNote}
                          </p>
                        ) : null}

                        {isOwn && a.status === 'pending' ? (
                          <p className="mt-1 text-xs text-[color:var(--warning-ink)]">
                            {ta('sodOwnRequest')}
                          </p>
                        ) : null}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {titleCase(a.subjectType)}
                      </TD>
                      <TD className="text-xs text-muted-foreground">
                        <div>{formatDate(a.createdAt)}</div>
                        {a.requestedByName ? (
                          <div className="truncate">{a.requestedByName}</div>
                        ) : null}
                      </TD>
                      <TD>
                        <StatusPill tone={TONE[a.status]}>
                          {statusLabel(a.status)}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setInspecting(a)}
                          >
                            {tl('reviewAction')}
                          </Button>
                          {a.status === 'pending' && a.canCurrentUserDecide ? (
                            <Button
                              size="sm"
                              iconLeft="check"
                              loading={busyKey === a.id}
                              disabled={busyKey !== null}
                              onClick={() =>
                                void run(
                                  a.id,
                                  () => decide(a, 'approve'),
                                  {
                                    success: ta('approved'),
                                    detail:
                                      a.subjectType === 'expense'
                                        ? ta('expenseApprovedDetail')
                                        : a.subjectType === 'budget'
                                          ? ta('budgetApprovedDetail')
                                          : a.subjectType === 'pastoral_content'
                                            ? ta('pastoralPublished')
                                            : ta('announcementPublished'),
                                    failure: ta('couldNotApprove'),
                                  },
                                )
                              }
                            >
                              {ta('approve')}
                            </Button>
                          ) : null}
                          {a.status === 'pending' && isOwn ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busyKey === `${a.id}:withdraw`}
                              disabled={busyKey !== null}
                              onClick={() =>
                                void run(
                                  `${a.id}:withdraw`,
                                  () => withdraw(a),
                                  {
                                    success: tl('withdrawSuccess'),
                                    detail: tl('withdrawSuccessBody'),
                                    failure: tl('withdrawFailed'),
                                  },
                                )
                              }
                            >
                              {tl('withdrawButton')}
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
        </ListState>
      </Panel>

      {inspecting ? (
        <ApprovalReviewDialog
          item={inspecting}
          currentUserId={user?.id ?? null}
          onClose={() => setInspecting(null)}
          onDecide={async (action, note) => {
            await decide(inspecting, action, note);
            push({
              tone: action === 'approve' ? 'success' : 'warning',
              title:
                action === 'approve'
                  ? ta('approved')
                  : action === 'request_changes'
                    ? tl('changesRequestedToast')
                    : ta('reject'),
              message:
                action === 'request_changes'
                  ? tl('changesRequestedToastBody')
                  : action === 'approve'
                    ? ta('expenseApprovedDetail')
                    : ta('rejectDesc'),
            });
            setInspecting(null);
          }}
          onWithdraw={async () => {
            await withdraw(inspecting);
            push({
              tone: 'info',
              title: tl('withdrawSuccess'),
              message: tl('withdrawSuccessBody'),
            });
            setInspecting(null);
          }}
        />
      ) : null}
    </div>
  );
}

function ApprovalReviewDialog({
  item,
  currentUserId,
  onClose,
  onDecide,
  onWithdraw,
}: {
  item: ApprovalRequestItem;
  currentUserId: string | null;
  onClose: () => void;
  onDecide: (
    action: 'approve' | 'request_changes' | 'reject',
    note?: string,
  ) => Promise<void>;
  onWithdraw: () => Promise<void>;
}): React.ReactElement {
  const ta = useTranslations('AdminApprovals');
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { push } = useToast();

  const [choice, setChoice] = useState<'approve' | 'request_changes' | 'reject'>(
    'approve',
  );
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isOwn =
    Boolean(currentUserId) &&
    item.requestedByUserId !== null &&
    item.requestedByUserId === currentUserId;
  const summary = item.subjectSummary;
  const evidenceId =
    item.attachmentMediaId ?? summary?.attachmentMediaId ?? null;

  const actionLabel = (act: string): string => {
    switch (act) {
      case 'submit':
        return tl('timelineSubmitted');
      case 'approve':
        return tl('timelineApproved');
      case 'request_changes':
        return tl('timelineChangesRequested');
      case 'reject':
        return tl('timelineRejected');
      case 'cancel':
        return tl('timelineCancelled');
      default:
        return titleCase(act);
    }
  };

  const submitDecision = async (): Promise<void> => {
    if (submitting) return;
    if (
      (choice === 'request_changes' || choice === 'reject') &&
      !note.trim()
    ) {
      setNoteError(tl('decisionNoteRequiredError'));
      return;
    }
    setNoteError(null);
    setSubmitting(true);
    try {
      await onDecide(choice, note.trim() || undefined);
    } catch (err) {
      push({
        tone: 'danger',
        title: ta('couldNotApprove'),
        message: errorMessage(err, tc('pleaseTryAgain')),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onWithdraw();
    } catch (err) {
      push({
        tone: 'danger',
        title: tl('withdrawFailed'),
        message: errorMessage(err, tc('pleaseTryAgain')),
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
      title={tl('inspectTitle')}
      size="lg"
      footer={
        <DialogFooter>
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            {tc('close')}
          </Button>
          {item.status === 'pending' && isOwn ? (
            <Button
              variant="secondary"
              loading={submitting}
              onClick={() => void handleWithdraw()}
            >
              {tl('withdrawButton')}
            </Button>
          ) : null}
          {item.status === 'pending' && item.canCurrentUserDecide ? (
            <Button
              variant={choice === 'reject' ? 'destructive' : 'primary'}
              loading={submitting}
              onClick={() => void submitDecision()}
            >
              {choice === 'approve'
                ? tl('decisionApprove')
                : choice === 'request_changes'
                  ? tl('decisionRequestChanges')
                  : tl('decisionReject')}
            </Button>
          ) : null}
        </DialogFooter>
      }
    >
      <div className="flex flex-col gap-5">
        <LifecycleStepper variant="approval" status={item.status} />

        <div className="rounded-xl border border-border bg-surface-muted/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{titleCase(item.subjectType)}</Badge>
                {summary?.missingAttachment && !evidenceId ? (
                  <Badge tone="gold">{tl('evidenceMissingBadge')}</Badge>
                ) : null}
              </div>
              <h3 className="mt-1.5 text-base font-semibold text-foreground">
                {summary?.title ??
                  ta('subjectRequest', { type: titleCase(item.subjectType) })}
              </h3>
              {summary?.subtitle ? (
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {summary.subtitle}
                </p>
              ) : null}
              <p className="mt-2 text-xs text-muted-foreground">
                {tl('requestedByLabel', {
                  name: item.requestedByName ?? '—',
                  date: formatDate(item.createdAt),
                })}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2">
              {summary?.amountMinor != null ? (
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {formatMoney(summary.amountMinor, summary.currency ?? 'TZS')}
                </p>
              ) : null}
              {summary?.href ? (
                <Link
                  href={summary.href}
                  className={cn(
                    buttonClassName({ variant: 'secondary', size: 'sm' }),
                    'gap-1 text-xs',
                  )}
                >
                  <span>{tl('openSourceModule')}</span>
                  <Icon name="external-link" size={13} />
                </Link>
              ) : null}
            </div>
          </div>

          {item.submissionNote ? (
            <div className="mt-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-xs">
              <p className="font-semibold text-foreground">
                {tl('submissionNoteHeading')}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">
                {item.submissionNote}
              </p>
            </div>
          ) : null}
        </div>

        {(evidenceId || summary?.missingAttachment) ? (
          <EvidencePreview
            mediaId={evidenceId}
            showMissingCallout={Boolean(summary?.missingAttachment)}
          />
        ) : null}

        <div className="rounded-xl border border-border bg-surface p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {tl('timelineHeading')}
          </h4>
          {item.actions.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {tl('timelineEmpty')}
            </p>
          ) : (
            <ol className="mt-3 space-y-3">
              {item.actions.map((act) => (
                <li key={act.id} className="flex items-start gap-2.5 text-xs">
                  <span
                    className={cn(
                      'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                      act.action === 'approve'
                        ? 'bg-[color:var(--success-soft)] text-[color:var(--success-ink)]'
                        : act.action === 'reject'
                          ? 'bg-[color:var(--danger-soft)] text-[color:var(--danger-ink)]'
                          : act.action === 'request_changes'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-surface-muted text-muted-foreground',
                    )}
                  >
                    <Icon
                      name={
                        act.action === 'approve'
                          ? 'check'
                          : act.action === 'reject' ||
                              act.action === 'request_changes'
                            ? 'alert-circle'
                            : 'clock'
                      }
                      size={12}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {actionLabel(act.action)}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {act.actorName ? `${act.actorName} · ` : ''}
                        {formatDate(act.actedAt)}
                      </span>
                    </div>
                    {act.note ? (
                      <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground">
                        {act.note}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {item.status === 'pending' && isOwn ? (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
            <Icon name="shield" size={15} className="mt-0.5 shrink-0" />
            <span>{tl('sodBanner')}</span>
          </div>
        ) : null}

        {item.status === 'pending' && item.canCurrentUserDecide ? (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
            <p className="text-sm font-semibold text-foreground">
              {tl('decisionSectionTitle')}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                ['approve', 'request_changes', 'reject'] as const
              ).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setChoice(opt);
                    setNoteError(null);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                    choice === opt
                      ? opt === 'reject'
                        ? 'border-[color:var(--danger-ink)] bg-[color:var(--danger-soft)] text-[color:var(--danger-ink)]'
                        : opt === 'request_changes'
                          ? 'border-amber-500 bg-amber-50 text-amber-950'
                          : 'border-brand-gold bg-brand-gold text-brand-charcoal'
                      : 'border-border bg-surface hover:bg-surface-muted',
                  )}
                >
                  <Icon
                    name={
                      opt === 'approve'
                        ? 'check'
                        : opt === 'request_changes'
                          ? 'edit'
                          : 'close'
                    }
                    size={14}
                  />
                  <span>
                    {opt === 'approve'
                      ? tl('decisionApprove')
                      : opt === 'request_changes'
                        ? tl('decisionRequestChanges')
                        : tl('decisionReject')}
                  </span>
                </button>
              ))}
            </div>

            <Field
              label={
                choice === 'approve'
                  ? tl('decisionNoteOptional')
                  : choice === 'request_changes'
                    ? tl('decisionChangesNoteRequired')
                    : tl('decisionRejectNoteRequired')
              }
              required={choice !== 'approve'}
              error={noteError ?? undefined}
            >
              <Textarea
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (noteError) setNoteError(null);
                }}
              />
            </Field>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
