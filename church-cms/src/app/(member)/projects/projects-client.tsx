'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { ApiError, apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  Card,
  CardSubtitle,
  CardTitle,
  Dialog,
  DialogFooter,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { formatMoney, formatServiceDate } from '../_shared/formatters';

interface MemberProject {
  id: string;
  code?: string;
  name: string;
  description: string | null;
  purpose?: string | null;
  contributionPolicy?: 'voluntary' | 'voluntary_commitment' | 'required';
  targetAmountMinor: number | null;
  currency: string;
  status: 'active' | 'closed';
  startsOn: string | null;
  endsOn: string | null;
  raisedMinor?: number;
  postedMinor?: number;
  committedMinor?: number;
  pendingMinor?: number;
  coverUrl?: string | null;
  media?: Array<{
    id: string;
    mediaAssetId: string;
    url: string;
    caption: string | null;
  }>;
  commitments?: Array<{
    id: string;
    amountMinor: number;
    currency: string;
    status: string;
    dueOn: string | null;
  }>;
  contributions?: Array<{
    id: string;
    amountMinor: number;
    currency: string;
    contributedOn: string;
    status: string;
    paymentReference: string | null;
  }>;
}

function todayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMinorUnits(value: string): number | null {
  const cleaned = value.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

function policyLabel(
  t: ReturnType<typeof useTranslations<'MemberProjects'>>,
  policy: MemberProject['contributionPolicy'],
): string {
  if (policy === 'voluntary_commitment') return t('policyCommitment');
  if (policy === 'required') return t('policyRequired');
  return t('policyVoluntary');
}

export function MemberProjectsClient(): React.ReactElement {
  const t = useTranslations('MemberProjects');
  const { push } = useToast();
  const [projects, setProjects] = useState<MemberProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [helping, setHelping] = useState<MemberProject | null>(null);
  const [active, setActive] = useState<MemberProject | null>(null);
  const [sent, setSent] = useState<Set<string>>(() => new Set());

  const load = useCallback(async (): Promise<void> => {
    try {
      const data = await apiFetch<MemberProject[]>(
        '/api/v1/projects?status=active&limit=50',
      );
      setProjects(Array.isArray(data) ? data : []);
      setError(null);
    } catch (e) {
      setProjects([]);
      setError(e instanceof ApiError ? e.message : t('connection'));
    }
  }, [t]);
  useLoadEffect(load);

  const openProject = async (project: MemberProject): Promise<void> => {
    try {
      const detail = await apiFetch<MemberProject>(`/api/v1/projects/${project.id}`);
      setActive(detail);
    } catch (e) {
      push({
        tone: 'danger',
        title: t('loadFail'),
        message: e instanceof ApiError ? e.message : t('connection'),
      });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('title')} lede={t('lede')} />

      {projects === null ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton size="block" />
          <Skeleton size="block" />
        </div>
      ) : error ? (
        <EmptyState
          icon="alert-circle"
          tone="peach"
          title={t('loadFail')}
          description={error}
          action={
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              {t('tryAgain')}
            </Button>
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon="briefcase"
          tone="gold"
          title={t('empty')}
          description={t('emptyBody')}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {projects.map((p) => {
            const raised = p.postedMinor ?? p.raisedMinor ?? 0;
            return (
              <li key={p.id}>
                <Card className="flex h-full flex-col gap-3 overflow-hidden p-0">
                  {p.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.coverUrl}
                      alt=""
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : null}
                  <div className="flex flex-col gap-3 p-5 pt-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <CardTitle>{p.name}</CardTitle>
                    <StatusPill tone="neutral">
                      {policyLabel(t, p.contributionPolicy)}
                    </StatusPill>
                  </div>
                  {p.code ? (
                    <p className="font-mono text-xs text-muted-foreground">{p.code}</p>
                  ) : null}
                  {p.targetAmountMinor ? (
                    <CardSubtitle>
                      {t('raisedOfGoal', {
                        raised: formatMoney(raised, p.currency),
                        goal: formatMoney(p.targetAmountMinor, p.currency),
                      })}
                    </CardSubtitle>
                  ) : null}
                  {p.description ? (
                    <p className="text-sm text-muted-foreground">{p.description}</p>
                  ) : null}
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Button size="sm" onClick={() => void openProject(p)}>
                      {t('viewProject')}
                    </Button>
                    {sent.has(p.id) ? (
                      <p className="self-center text-sm font-medium text-[color:var(--success-ink)]">
                        {t('thanksSent')}
                      </p>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        iconLeft="hand"
                        onClick={() => setHelping(p)}
                      >
                        {t('idLikeToHelp')}
                      </Button>
                    )}
                  </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {helping ? (
        <InterestDialog
          project={helping}
          onClose={() => setHelping(null)}
          onSent={() => {
            setSent((s) => new Set(s).add(helping.id));
            push({
              tone: 'success',
              title: t('interestSent'),
              message: t('teamReview', { name: helping.name }),
            });
            setHelping(null);
          }}
        />
      ) : null}

      {active ? (
        <ProjectDetailDialog
          project={active}
          onClose={() => setActive(null)}
          onRefresh={async () => {
            const detail = await apiFetch<MemberProject>(
              `/api/v1/projects/${active.id}`,
            );
            setActive(detail);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function ProjectDetailDialog({
  project,
  onClose,
  onRefresh,
}: {
  project: MemberProject;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}): React.ReactElement {
  const t = useTranslations('MemberProjects');
  const { push } = useToast();
  const [mode, setMode] = useState<'view' | 'contribute' | 'commit'>('view');
  const policy = project.contributionPolicy ?? 'voluntary';
  const posted = project.postedMinor ?? project.raisedMinor ?? 0;

  return (
    <Dialog
      open
      onClose={onClose}
      title={project.name}
      description={policyLabel(t, policy)}
      size="md"
      sheetOnMobile
      footer={
        mode === 'view' ? (
          <DialogFooter>
            <Button variant="secondary" onClick={onClose}>
              {t('close')}
            </Button>
            {policy === 'voluntary_commitment' ? (
              <Button variant="secondary" onClick={() => setMode('commit')}>
                {t('makeCommitment')}
              </Button>
            ) : null}
            <Button onClick={() => setMode('contribute')}>{t('confirmPayment')}</Button>
          </DialogFooter>
        ) : null
      }
    >
      {mode === 'view' ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {policy === 'voluntary_commitment'
              ? t('policyCommitmentBody')
              : t('policyVoluntaryBody')}
          </p>
          {project.targetAmountMinor ? (
            <p className="text-sm">
              {t('raisedOfGoal', {
                raised: formatMoney(posted, project.currency),
                goal: formatMoney(project.targetAmountMinor, project.currency),
              })}
            </p>
          ) : null}
          {project.description ? (
            <p className="text-sm text-muted-foreground">{project.description}</p>
          ) : null}

          {(project.media ?? []).length > 0 ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t('projectGallery')}</h3>
              <ul className="grid grid-cols-2 gap-2">
                {project.media!.map((item) => (
                  <li key={item.id} className="overflow-hidden rounded-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.caption ?? ''}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{t('myContributions')}</h3>
            {(project.contributions ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('noMyContributions')}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {project.contributions!.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>
                      {formatServiceDate(c.contributedOn)} · {formatMoney(c.amountMinor, c.currency)}
                    </span>
                    <StatusPill
                      tone={
                        c.status === 'posted'
                          ? 'success'
                          : c.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {c.status}
                    </StatusPill>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {policy === 'voluntary_commitment' ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t('myCommitments')}</h3>
              {(project.commitments ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('noMyCommitments')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {project.commitments!.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span>{formatMoney(c.amountMinor, c.currency)}</span>
                      <StatusPill tone={c.status === 'fulfilled' ? 'success' : 'neutral'}>
                        {c.status}
                      </StatusPill>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {mode === 'contribute' ? (
        <ContributeForm
          project={project}
          onCancel={() => setMode('view')}
          onDone={async () => {
            push({
              tone: 'success',
              title: t('paymentSubmitted'),
              message: t('paymentSubmittedBody'),
            });
            setMode('view');
            await onRefresh();
          }}
        />
      ) : null}

      {mode === 'commit' ? (
        <CommitForm
          project={project}
          onCancel={() => setMode('view')}
          onDone={async () => {
            push({
              tone: 'success',
              title: t('commitmentSaved'),
              message: t('commitmentSavedBody'),
            });
            setMode('view');
            await onRefresh();
          }}
        />
      ) : null}
    </Dialog>
  );
}

function ContributeForm({
  project,
  onCancel,
  onDone,
}: {
  project: MemberProject;
  onCancel: () => void;
  onDone: () => Promise<void>;
}): React.ReactElement {
  const t = useTranslations('MemberProjects');
  const [amount, setAmount] = useState('');
  const [contributedOn, setContributedOn] = useState(todayLocalIso);
  const [paymentReference, setPaymentReference] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const amountMinor = toMinorUnits(amount);
    if (amountMinor === null) {
      setError(t('enterValidAmount'));
      return;
    }
    setSending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/projects/${project.id}/contributions`, {
        method: 'POST',
        json: {
          amountMinor,
          contributedOn,
          ...(paymentReference.trim()
            ? { paymentReference: paymentReference.trim() }
            : {}),
        },
      });
      await onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('sendFail'));
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('confirmPaymentBody')}</p>
      {error ? (
        <p role="alert" className="text-sm text-[color:var(--danger-ink)]">
          {error}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('amount')} required>
          <Input
            data-autofocus
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label={t('date')} required>
          <Input
            type="date"
            value={contributedOn}
            onChange={(e) => setContributedOn(e.target.value)}
          />
        </Field>
      </div>
      <Field label={t('paymentReference')}>
        <Input
          value={paymentReference}
          onChange={(e) => setPaymentReference(e.target.value)}
          maxLength={120}
          placeholder={t('paymentReferenceHint')}
        />
      </Field>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel} disabled={sending}>
          {t('cancel')}
        </Button>
        <Button loading={sending} onClick={() => void submit()}>
          {t('submitPayment')}
        </Button>
      </DialogFooter>
    </div>
  );
}

function CommitForm({
  project,
  onCancel,
  onDone,
}: {
  project: MemberProject;
  onCancel: () => void;
  onDone: () => Promise<void>;
}): React.ReactElement {
  const t = useTranslations('MemberProjects');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const amountMinor = toMinorUnits(amount);
    if (amountMinor === null) {
      setError(t('enterValidAmount'));
      return;
    }
    setSending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/projects/${project.id}/commitments`, {
        method: 'POST',
        json: {
          amountMinor,
          ...(dueOn ? { dueOn } : {}),
        },
      });
      await onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('sendFail'));
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t('commitmentBody')}</p>
      {error ? (
        <p role="alert" className="text-sm text-[color:var(--danger-ink)]">
          {error}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('amount')} required>
          <Input
            data-autofocus
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label={t('dueOptional')}>
          <Input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel} disabled={sending}>
          {t('cancel')}
        </Button>
        <Button loading={sending} onClick={() => void submit()}>
          {t('saveCommitment')}
        </Button>
      </DialogFooter>
    </div>
  );
}

function InterestDialog({
  project,
  onClose,
  onSent,
}: {
  project: MemberProject;
  onClose: () => void;
  onSent: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberProjects');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setSending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/projects/${project.id}/interest`, {
        method: 'POST',
        json: note.trim() ? { note: note.trim() } : {},
      });
      onSent();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('sendFail'));
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!sending) onClose();
      }}
      title={t('helpWith', { name: project.name })}
      description={t('helpDesc')}
      size="sm"
      sheetOnMobile
      footer={
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {t('cancel')}
          </Button>
          <Button loading={sending} onClick={() => void submit()}>
            {t('send')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="flex flex-col gap-3">
        {error ? (
          <p role="alert" className="text-sm text-[color:var(--danger-ink)]">
            {error}
          </p>
        ) : null}
        <Field label={t('note')}>
          <Textarea
            data-autofocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={t('notePlaceholder')}
          />
        </Field>
      </div>
    </Dialog>
  );
}
