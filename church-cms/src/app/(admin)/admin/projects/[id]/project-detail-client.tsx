'use client';

import { useTranslations } from 'next-intl';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  FilePickerButton,
  Input,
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
  useObjectUrls,
} from '@/app/_ekklesia/ui';
import type { Person } from '../../../_lib/api-types';
import { FormDialog, InlineAlert, PersonPicker, useRowAction } from '../../../_components/kit';
import { errorMessage, todayLocalIso, toMinorUnits } from '../../../_lib/errors';
import { formatDate, formatMoney, titleCase } from '../../../_lib/format';
import { usePeopleNames } from '../../../_lib/use-people-names';
import type { Project } from '../project-types';

export function ProjectDetailClient({ projectId }: { projectId: string }): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'assign' | 'contribute' | 'commit' | 'close' | null>(
    null,
  );
  const [mediaBusy, setMediaBusy] = useState(false);
  const [pendingMediaFiles, setPendingMediaFiles] = useState<File[]>([]);
  const pendingPreviewUrls = useObjectUrls(pendingMediaFiles);
  const { busyKey, run } = useRowAction();

  const load = useCallback(async (): Promise<void> => {
    try {
      setProject(await apiFetch<Project>(`/api/v1/projects/${projectId}`));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, tp('unableLoad')));
    }
  }, [projectId, tp]);
  useLoadEffect(load);

  const names = usePeopleNames([
    ...(project?.assignments ?? []).map((a) => a.personId),
    ...(project?.contributions ?? []).map((c) => c.personId),
    ...(project?.commitments ?? []).map((c) => c.personId),
    ...(project?.interestRequests ?? []).map((r) => r.personId),
    project?.ownerPersonId ?? null,
  ]);

  if (error && !project) {
    return (
      <div className="flex flex-col gap-4">
        <InlineAlert>{error}</InlineAlert>
        <Link href="/admin/projects" className="text-sm underline">
          {tp('backToProjects')}
        </Link>
      </div>
    );
  }
  if (!project) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton size="block" />
        <Skeleton size="block" />
      </div>
    );
  }

  const posted = project.postedMinor ?? project.raisedMinor ?? 0;
  const pending = project.pendingMinor ?? 0;
  const committed = project.committedMinor ?? 0;
  const target = project.targetAmountMinor ?? 0;
  const pct = target > 0 ? Math.min(100, Math.round((posted / target) * 100)) : null;
  const pendingContributions = (project.contributions ?? []).filter((c) => c.status === 'pending');

  const decideInterest = (requestId: string, action: 'accept' | 'decline'): void => {
    void run(
      `${requestId}:${action}`,
      () =>
        apiFetch(`/api/v1/projects/interest-requests/${requestId}/decision`, {
          method: 'POST',
          json: { action },
        }),
      action === 'accept'
        ? { success: tp('volunteerAdded'), detail: tp('volunteerAddedDetail'), failure: tp('couldNotAccept') }
        : { success: tp('interestDeclined'), failure: tp('couldNotDecline') },
    ).then((ok) => {
      if (ok) void load();
    });
  };

  const decideContribution = (contributionId: string, action: 'verify' | 'reject'): void => {
    void run(
      `${contributionId}:${action}`,
      async () => {
        let reason: string | undefined;
        if (action === 'reject') {
          const entered = window.prompt(tp('rejectReasonPrompt'));
          if (!entered?.trim()) throw new Error(tp('rejectReasonRequired'));
          reason = entered.trim();
        }
        await apiFetch(`/api/v1/projects/contributions/${contributionId}/decision`, {
          method: 'POST',
          json: { action, ...(reason ? { reason } : {}) },
        });
      },
      action === 'verify'
        ? { success: tp('contributionVerified'), failure: tp('couldNotVerify') }
        : { success: tp('contributionRejected'), failure: tp('couldNotReject') },
    ).then((ok) => {
      if (ok) void load();
    });
  };

  const policyLabel =
    project.contributionPolicy === 'voluntary_commitment'
      ? tp('policyCommitment')
      : project.contributionPolicy === 'required'
        ? tp('policyRequired')
        : tp('policyVoluntary');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<Link href="/admin/projects">{tp('projects')}</Link>}
        title={project.name}
        lede={project.description ?? undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            {project.status === 'draft' ? (
              <Button
                variant="secondary"
                loading={busyKey === 'submit'}
                disabled={busyKey !== null}
                onClick={() => {
                  void run(
                    'submit',
                    () =>
                      apiFetch(`/api/v1/projects/${project.id}/submit`, { method: 'POST' }),
                    { success: tp('submitted'), failure: tp('couldNotSubmit') },
                  ).then((ok) => {
                    if (ok) void load();
                  });
                }}
              >
                {tp('submitForApproval')}
              </Button>
            ) : null}
            {project.status === 'active' ? (
              <>
                <Button variant="secondary" iconLeft="user-plus" onClick={() => setDialog('assign')}>
                  {tp('assignPerson')}
                </Button>
                {project.contributionPolicy === 'voluntary_commitment' ? (
                  <Button variant="secondary" iconLeft="file" onClick={() => setDialog('commit')}>
                    {tp('recordCommitment')}
                  </Button>
                ) : null}
                <Button iconLeft="coin" onClick={() => setDialog('contribute')}>
                  {tp('recordContribution')}
                </Button>
                <Button variant="secondary" onClick={() => setDialog('close')}>
                  {tp('closeProject')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <Panel
        title={tp('projectPhotos')}
        subtitle={tp('projectPhotosHint')}
      >
        <div className="flex flex-col gap-3">
          {(project.media ?? []).length > 0 || pendingMediaFiles.length > 0 ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {(project.media ?? []).map((item) => (
                <li key={item.id} className="relative overflow-hidden rounded-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.caption ?? ''}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  {project.status !== 'closed' ? (
                    <button
                      type="button"
                      disabled={mediaBusy}
                      className="absolute right-1.5 top-1.5 rounded-md bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-foreground"
                      onClick={() => {
                        const nextIds = (project.media ?? [])
                          .filter((m) => m.id !== item.id)
                          .map((m) => m.mediaAssetId);
                        setMediaBusy(true);
                        void apiFetch(`/api/v1/projects/${project.id}`, {
                          method: 'PATCH',
                          json: { mediaIds: nextIds },
                        })
                          .then(() => load())
                          .finally(() => setMediaBusy(false));
                      }}
                    >
                      {tp('removePhoto')}
                    </button>
                  ) : null}
                </li>
              ))}
              {pendingMediaFiles.map((file, index) => {
                const src = pendingPreviewUrls[index];
                return (
                  <li
                    key={`pending-${file.name}-${file.size}-${file.lastModified}-${index}`}
                    className="relative overflow-hidden rounded-lg border border-dashed border-border opacity-80"
                  >
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={src}
                        alt={file.name}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    ) : (
                      <div className="aspect-[4/3] w-full bg-surface-muted" />
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon="image"
              tone="gold"
              title={tp('noProjectPhotos')}
              description={tp('noProjectPhotosBody')}
            />
          )}
          {project.status !== 'closed' ? (
            <FilePickerButton
              multiple
              disabled={mediaBusy || (project.media?.length ?? 0) >= 12}
              onFiles={(files) => {
                if (files.length === 0) return;
                const room = 12 - (project.media?.length ?? 0);
                const nextFiles = files.slice(0, Math.max(0, room));
                if (nextFiles.length === 0) return;
                setPendingMediaFiles(nextFiles);
                setMediaBusy(true);
                void (async () => {
                  try {
                    const existing = (project.media ?? []).map(
                      (m) => m.mediaAssetId,
                    );
                    const uploadedIds: string[] = [];
                    for (const file of nextFiles) {
                      const form = new FormData();
                      form.append('file', file);
                      form.append('kind', 'project_image');
                      const uploaded = await apiFetch<{ id: string }>(
                        '/api/v1/media/uploads',
                        { method: 'POST', body: form },
                      );
                      uploadedIds.push(uploaded.id);
                    }
                    await apiFetch(`/api/v1/projects/${project.id}`, {
                      method: 'PATCH',
                      json: { mediaIds: [...existing, ...uploadedIds] },
                    });
                    await load();
                  } finally {
                    setPendingMediaFiles([]);
                    setMediaBusy(false);
                  }
                })();
              }}
            />
          ) : null}
        </div>
      </Panel>

      <Panel title={tp('progress')}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {formatMoney(posted, project.currency)}
            </span>
            <span className="text-sm text-muted-foreground">
              {target > 0 ? tp('ofGoal', { amount: formatMoney(target, project.currency) }) : tp('noGoalSet')}
            </span>
          </div>
          {pct !== null ? (
            <div
              className="h-2 overflow-hidden rounded-full bg-surface-muted"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={tp('raisedAria')}
            >
              <div className="h-full bg-brand-gold" style={{ width: `${pct}%` }} />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
            <StatusPill tone={project.status === 'active' ? 'success' : 'neutral'}>
              {titleCase(project.status)}
            </StatusPill>
            <span className="font-mono text-xs">{project.code}</span>
            <span>{policyLabel}</span>
            <span>
              {project.startsOn ? formatDate(project.startsOn) : tp('openStart')} –{' '}
              {project.endsOn ? formatDate(project.endsOn) : tp('ongoing')}
            </span>
          </div>
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <div className="text-muted-foreground">{tp('postedIncome')}</div>
              <div className="tabular-nums font-medium">{formatMoney(posted, project.currency)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">{tp('pendingVerify')}</div>
              <div className="tabular-nums font-medium">{formatMoney(pending, project.currency)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">{tp('commitmentsTotal')}</div>
              <div className="tabular-nums font-medium">{formatMoney(committed, project.currency)}</div>
            </div>
          </div>
        </div>
      </Panel>

      {pendingContributions.length > 0 ? (
        <Panel title={tp('verifyQueue')} subtitle={tp('verifyQueueSubtitle')} flush>
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tp('date')}</TH>
                  <TH>{tp('from')}</TH>
                  <TH className="text-right">{tp('amount')}</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {pendingContributions.map((c) => (
                  <TR key={c.id}>
                    <TD className="text-sm">{formatDate(c.contributedOn)}</TD>
                    <TD className="text-sm">
                      {c.personId ? (names[c.personId] ?? '…') : tp('anonymous')}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(c.amountMinor, c.currency)}
                    </TD>
                    <TD className="text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          loading={busyKey === `${c.id}:verify`}
                          disabled={busyKey !== null}
                          onClick={() => decideContribution(c.id, 'verify')}
                        >
                          {tp('verify')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyKey === `${c.id}:reject`}
                          disabled={busyKey !== null}
                          onClick={() => decideContribution(c.id, 'reject')}
                        >
                          {tp('reject')}
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </Panel>
      ) : null}

      <Panel
        title={tp('volunteerInterest')}
        subtitle={tp('volunteerInterestSubtitle')}
        flush
      >
        {(project.interestRequests ?? []).length === 0 ? (
          <EmptyState icon="hand" tone="neutral" title={tp('noPendingInterest')} />
        ) : (
          <TableWrap>
            <Table>
              <TBody>
                {project.interestRequests!.map((r) => (
                  <TR key={r.id}>
                    <TD className="font-medium text-foreground">{names[r.personId] ?? '…'}</TD>
                    <TD className="text-sm text-muted-foreground">{r.note ?? ''}</TD>
                    <TD className="text-sm text-muted-foreground">{formatDate(r.createdAt)}</TD>
                    <TD className="text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          size="sm"
                          loading={busyKey === `${r.id}:accept`}
                          disabled={busyKey !== null}
                          onClick={() => decideInterest(r.id, 'accept')}
                        >
                          {tp('accept')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyKey === `${r.id}:decline`}
                          disabled={busyKey !== null}
                          onClick={() => decideInterest(r.id, 'decline')}
                        >
                          {tp('decline')}
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={tp('team')} subtitle={tp('peopleCount', { count: project.assignments?.length ?? 0 })} flush>
          {(project.assignments ?? []).length === 0 ? (
            <EmptyState icon="users" tone="neutral" title={tp('nobodyAssigned')} />
          ) : (
            <TableWrap>
              <Table>
                <TBody>
                  {project.assignments!.map((a) => (
                    <TR key={a.id}>
                      <TD>
                        <Link href={`/admin/people/${a.personId}`} className="font-medium hover:underline">
                          {names[a.personId] ?? '…'}
                        </Link>
                      </TD>
                      <TD className="text-sm text-muted-foreground">{a.role ?? tp('volunteer')}</TD>
                      <TD>
                        <StatusPill tone={a.status === 'active' ? 'success' : 'neutral'}>
                          {titleCase(a.status)}
                        </StatusPill>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </Panel>

        <Panel
          title={tp('contributions')}
          subtitle={tp('recordedCount', { count: project.contributions?.length ?? 0 })}
          flush
        >
          {(project.contributions ?? []).length === 0 ? (
            <EmptyState icon="coin" tone="neutral" title={tp('noContributions')} />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tp('date')}</TH>
                    <TH>{tp('from')}</TH>
                    <TH>{tp('status')}</TH>
                    <TH className="text-right">{tp('amount')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {project.contributions!.map((c) => (
                    <TR key={c.id}>
                      <TD className="text-sm">{formatDate(c.contributedOn)}</TD>
                      <TD className="text-sm">{c.personId ? (names[c.personId] ?? '…') : tp('anonymous')}</TD>
                      <TD>
                        <StatusPill
                          tone={
                            c.status === 'posted'
                              ? 'success'
                              : c.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                          }
                        >
                          {titleCase(c.status)}
                        </StatusPill>
                      </TD>
                      <TD className="text-right tabular-nums">{formatMoney(c.amountMinor, c.currency)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </Panel>
      </div>

      {project.contributionPolicy === 'voluntary_commitment' ? (
        <Panel
          title={tp('commitments')}
          subtitle={tp('commitmentsSubtitle')}
          flush
        >
          {(project.commitments ?? []).length === 0 ? (
            <EmptyState icon="file" tone="neutral" title={tp('noCommitments')} />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tp('from')}</TH>
                    <TH>{tp('status')}</TH>
                    <TH>{tp('due')}</TH>
                    <TH className="text-right">{tp('amount')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {project.commitments!.map((c) => (
                    <TR key={c.id}>
                      <TD className="text-sm">{names[c.personId] ?? '…'}</TD>
                      <TD>
                        <StatusPill tone={c.status === 'fulfilled' ? 'success' : 'neutral'}>
                          {titleCase(c.status)}
                        </StatusPill>
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {c.dueOn ? formatDate(c.dueOn) : tp('emDash')}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {formatMoney(c.amountMinor, c.currency)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </Panel>
      ) : null}

      {dialog === 'assign' ? (
        <AssignDialog
          projectId={project.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void load();
          }}
        />
      ) : null}
      {dialog === 'contribute' ? (
        <ContributionDialog
          projectId={project.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void load();
          }}
        />
      ) : null}
      {dialog === 'commit' ? (
        <CommitmentDialog
          projectId={project.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void load();
          }}
        />
      ) : null}
      {dialog === 'close' ? (
        <CloseProjectDialog
          projectId={project.id}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function CloseProjectDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string;
  onClose: () => void;
  onDone: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [dispositionNote, setDispositionNote] = useState('');
  const [accountabilityReport, setAccountabilityReport] = useState('');
  return (
    <FormDialog
      title={tp('closeProject')}
      submitLabel={tp('confirmClose')}
      size="md"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!dispositionNote.trim()) e.dispositionNote = tp('dispositionRequired');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch(`/api/v1/projects/${projectId}/close`, {
          method: 'POST',
          json: {
            dispositionNote: dispositionNote.trim(),
            ...(accountabilityReport.trim()
              ? { accountabilityReport: accountabilityReport.trim() }
              : {}),
          },
        });
        onDone();
      }}
    >
      {(errors) => (
        <>
          <p className="text-sm text-muted-foreground">{tp('closeProjectBody')}</p>
          <Field label={tp('dispositionNote')} required error={errors.dispositionNote}>
            <Input
              data-autofocus
              value={dispositionNote}
              onChange={(e) => setDispositionNote(e.target.value)}
              maxLength={5000}
            />
          </Field>
          <Field label={tp('accountabilityReport')} hint={tp('optional')} error={errors.accountabilityReport}>
            <Input
              value={accountabilityReport}
              onChange={(e) => setAccountabilityReport(e.target.value)}
              maxLength={20000}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function AssignDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string;
  onClose: () => void;
  onDone: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [person, setPerson] = useState<Person | null>(null);
  const [role, setRole] = useState('');
  return (
    <FormDialog
      title={tp('assignPerson')}
      submitLabel={tp('assign')}
      size="sm"
      onClose={onClose}
      validate={(): Record<string, string> => (person ? {} : { personId: tp('pickPerson') })}
      onSubmit={async () => {
        await apiFetch(`/api/v1/projects/${projectId}/assignments`, {
          method: 'POST',
          json: { personId: person!.id, ...(role.trim() ? { role: role.trim() } : {}) },
        });
        onDone();
      }}
    >
      {(errors) => (
        <>
          <PersonPicker required value={person} onChange={setPerson} error={errors.personId} />
          <Field label={tp('role')} hint={tp('roleHint')} error={errors.role}>
            <Input value={role} onChange={(e) => setRole(e.target.value)} maxLength={100} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function ContributionDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string;
  onClose: () => void;
  onDone: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [amount, setAmount] = useState('');
  const [contributedOn, setContributedOn] = useState(todayLocalIso);
  const [person, setPerson] = useState<Person | null>(null);
  const [paymentReference, setPaymentReference] = useState('');
  return (
    <FormDialog
      title={tp('recordContribution')}
      submitLabel={tp('record')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (toMinorUnits(amount) === null) e.amountMinor = tp('amountGtZero');
        if (!contributedOn) e.contributedOn = tp('chooseDate');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch(`/api/v1/projects/${projectId}/contributions`, {
          method: 'POST',
          json: {
            amountMinor: toMinorUnits(amount),
            contributedOn,
            ...(person ? { personId: person.id } : {}),
            ...(paymentReference.trim()
              ? { paymentReference: paymentReference.trim() }
              : {}),
          },
        });
        onDone();
      }}
    >
      {(errors) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tp('amountTzs')} required error={errors.amountMinor}>
              <Input
                data-autofocus
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label={tp('date')} required error={errors.contributedOn}>
              <Input
                type="date"
                value={contributedOn}
                onChange={(e) => setContributedOn(e.target.value)}
              />
            </Field>
          </div>
          <PersonPicker label={tp('contributorOptional')} value={person} onChange={setPerson} error={errors.personId} />
          <Field label={tp('paymentReference')} hint={tp('optional')} error={errors.paymentReference}>
            <Input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              maxLength={120}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function CommitmentDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string;
  onClose: () => void;
  onDone: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [amount, setAmount] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [person, setPerson] = useState<Person | null>(null);
  return (
    <FormDialog
      title={tp('recordCommitment')}
      submitLabel={tp('saveCommitment')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!person) e.personId = tp('pickPerson');
        if (toMinorUnits(amount) === null) e.amountMinor = tp('amountGtZero');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch(`/api/v1/projects/${projectId}/commitments`, {
          method: 'POST',
          json: {
            personId: person!.id,
            amountMinor: toMinorUnits(amount),
            ...(dueOn ? { dueOn } : {}),
          },
        });
        onDone();
      }}
    >
      {(errors) => (
        <>
          <PersonPicker required value={person} onChange={setPerson} error={errors.personId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tp('amountTzs')} required error={errors.amountMinor}>
              <Input
                data-autofocus
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label={tp('due')} hint={tp('optional')} error={errors.dueOn}>
              <Input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
            </Field>
          </div>
        </>
      )}
    </FormDialog>
  );
}
