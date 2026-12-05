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
import {
  Button,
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
} from '@/app/_ekklesia/ui';
import type { Announcement } from '../../_lib/api-types';
import { FormDialog, ListState, useRowAction } from '../../_components/kit';
import { asList } from '../../_lib/list';
import { formatDate, formatMoney, titleCase } from '../../_lib/format';
import { useApiList } from '../../_lib/use-api-list';
import type { Expense } from '../finance/expenses/expense-types';

interface ApprovalRequest {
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
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  currentStep: number;
  createdAt: string;
}

interface PastoralSubject {
  id: string;
  title: string;
  summary: string | null;
  contentType: string;
}

interface BudgetSubject {
  id: string;
  name: string;
  plannedMinor: number;
  periodKind: string;
  periodKey: string;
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

const STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];

const TONE = {
  pending: 'pending',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
} as const;

type Decision = { approval: ApprovalRequest; action: 'approve' | 'reject' };

const EMPTY_QUEUES: QueueCounts = {
  membershipApplications: null,
  unitJoins: null,
  appointmentRequests: null,
  corrections: null,
  absences: null,
  carePending: null,
  aidFinance: null,
};

export function ApprovalsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const ta = useTranslations('AdminApprovals');
  const tc = useTranslations('Common');
  const { user } = useSession();
  const { hasAnyRole } = useRole();
  const [status, setStatus] = useState<Status>('pending');
  const approvals = useApiList<ApprovalRequest>(
    `/api/v1/approval-requests?status=${status}&limit=100`,
  );
  // Subject details (best effort: a 403 just leaves the summary generic).
  const expenses = useApiList<Expense>('/api/v1/expenses?limit=100');
  const announcements = useApiList<Announcement>('/api/v1/announcements');
  const budgets = useApiList<BudgetSubject>('/api/v1/budgets');
  const pastoral = useApiList<PastoralSubject>(
    '/api/v1/pastoral/contents?status=pending_approval&limit=100',
  );
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [queues, setQueues] = useState<QueueCounts>(EMPTY_QUEUES);
  const { busyKey, run } = useRowAction();

  const isPastoralAudience = hasAnyRole(
    'senior_pastor',
    'pastoral_leadership',
    'pastor',
    'church_administrator',
  );

  const loadQueues = useCallback(async (): Promise<void> => {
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
  }, []);
  useLoadEffect(loadQueues);

  const subjects = useMemo(() => {
    const map = new Map<string, { title: string; detail?: string; href?: string }>();
    for (const e of expenses.items) {
      map.set(e.id, {
        title: e.purpose,
        detail: `${formatMoney(e.amountMinor, e.currency)} · ${formatDate(e.expenseDate)}`,
        href: '/admin/finance/expenses',
      });
    }
    for (const a of announcements.items) {
      map.set(a.id, {
        title: a.title,
        detail: a.body.slice(0, 120),
        href: '/admin/messaging/announcements',
      });
    }
    for (const b of budgets.items) {
      map.set(b.id, {
        title: b.name,
        detail: `${formatMoney(b.plannedMinor)} · ${b.periodKind} ${b.periodKey}`,
        href: '/admin/finance/budgets',
      });
    }
    for (const p of pastoral.items) {
      map.set(p.id, {
        title: p.title,
        detail: p.summary?.slice(0, 120) ?? p.contentType,
        href: '/admin/pastoral',
      });
    }
    return map;
  }, [expenses.items, announcements.items, budgets.items, pastoral.items]);

  const decide = async (d: Decision, note?: string): Promise<void> => {
    await apiFetch(`/api/v1/approval-requests/${d.approval.id}/decision`, {
      method: 'POST',
      json: { action: d.action, ...(note ? { note } : {}) },
    });
    void approvals.reload();
    void expenses.reload();
    void budgets.reload();
    void pastoral.reload();
  };

  const queueLinks: Array<{
    key: keyof QueueCounts;
    href: string;
    label: string;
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
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('approvals')}
        lede={isPastoralAudience ? ta('ledePastoral') : ta('ledeGeneral')}
      />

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

      <Tabs value={status} onValueChange={(v) => setStatus(v as Status)}>
        <TabList aria-label={ta('statusAria')}>
          {STATUSES.map((s) => (
            <Tab key={s} value={s}>
              {titleCase(s)}
            </Tab>
          ))}
        </TabList>
      </Tabs>

      <Panel
        title={ta('statusRequests', { status: titleCase(status) })}
        subtitle={
          approvals.loading
            ? tc('loading')
            : tc('shownCount', { count: approvals.items.length })
        }
        flush
      >
        <ListState
          loading={approvals.loading}
          error={approvals.error}
          forbidden={approvals.forbidden}
          isEmpty={approvals.items.length === 0}
          onRetry={() => void approvals.reload()}
          empty={{
            icon: 'check-circle',
            title:
              status === 'pending'
                ? ta('nothingWaiting')
                : ta('noStatusRequests', { status }),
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
                  {status === 'pending' ? (
                    <TH className="text-right">{ta('decision')}</TH>
                  ) : null}
                </TR>
              </THead>
              <TBody>
                {approvals.items.map((a) => {
                  const subject = subjects.get(a.subjectId);
                  const isOwn =
                    Boolean(user?.id) &&
                    a.requestedByUserId !== null &&
                    a.requestedByUserId === user?.id;
                  return (
                    <TR key={a.id}>
                      <TD>
                        <div className="font-medium text-foreground">
                          {subject?.href ? (
                            <Link href={subject.href} className="hover:underline">
                              {subject.title}
                            </Link>
                          ) : (
                            (subject?.title ??
                              ta('subjectRequest', {
                                type: titleCase(a.subjectType),
                              }))
                          )}
                        </div>
                        {subject?.detail ? (
                          <div className="line-clamp-1 text-xs text-muted-foreground">
                            {subject.detail}
                          </div>
                        ) : null}
                        {isOwn && status === 'pending' ? (
                          <p className="mt-1 text-xs text-[color:var(--warning-ink)]">
                            {ta('sodOwnRequest')}
                          </p>
                        ) : null}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {titleCase(a.subjectType)}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {formatDate(a.createdAt)}
                      </TD>
                      <TD>
                        <StatusPill tone={TONE[a.status]}>
                          {titleCase(a.status)}
                        </StatusPill>
                      </TD>
                      {status === 'pending' ? (
                        <TD className="text-right">
                          {isOwn ? (
                            <span className="text-xs text-muted-foreground">
                              {ta('sodBlocked')}
                            </span>
                          ) : (
                            <div className="inline-flex gap-2">
                              <Button
                                size="sm"
                                iconLeft="check"
                                loading={busyKey === a.id}
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void run(
                                    a.id,
                                    () =>
                                      decide({ approval: a, action: 'approve' }),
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
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  setDeciding({ approval: a, action: 'reject' })
                                }
                              >
                                {ta('reject')}
                              </Button>
                            </div>
                          )}
                        </TD>
                      ) : null}
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        </ListState>
      </Panel>

      {deciding ? (
        <RejectDialog
          onClose={() => setDeciding(null)}
          onReject={async (note) => {
            await decide(deciding, note);
            setDeciding(null);
          }}
        />
      ) : null}
    </div>
  );
}

function RejectDialog({
  onClose,
  onReject,
}: {
  onClose: () => void;
  onReject: (note: string | undefined) => Promise<void>;
}): React.ReactElement {
  const ta = useTranslations('AdminApprovals');
  const [note, setNote] = useState('');
  return (
    <FormDialog
      title={ta('rejectTitle')}
      description={ta('rejectDesc')}
      submitLabel={ta('reject')}
      submitVariant="destructive"
      size="sm"
      onClose={onClose}
      onSubmit={() => onReject(note.trim() || undefined)}
    >
      {(errors) => (
        <Field label={ta('note')} hint={ta('noteHint')} error={errors.note}>
          <Textarea
            data-autofocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={3}
          />
        </Field>
      )}
    </FormDialog>
  );
}
