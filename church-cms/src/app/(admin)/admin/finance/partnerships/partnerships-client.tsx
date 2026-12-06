'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  PageHeader,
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
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState, useRowAction } from '../../../_components/kit';
import type { OrganisationalUnit } from '../../../_lib/api-types';
import { todayLocalIso, toMinorUnits } from '../../../_lib/errors';
import { formatDate, formatMoney } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';

interface Partnership {
  id: string;
  personId: string;
  organisationalUnitId: string;
  amountMinor: number;
  currency: string;
  frequency: string;
  startsOn: string;
  status: string;
  memberNote: string | null;
}

interface Contribution {
  id: string;
  partnershipId: string;
  amountMinor: number;
  currency: string;
  paidOn: string;
  status: string;
  source: string;
  reference: string | null;
}

const FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'annually',
] as const;

export function PartnershipsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const { can } = useRole();
  const confidential = can('partnerships:confidential_read');
  const canApprove = can('partnerships:approve');
  const canVerify = can('partnerships:payment_verify');
  const canAggregate = can('partnerships:aggregate_read');

  const partnerships = useApiList<Partnership>('/api/v1/partnerships?limit=100');
  const units = useApiList<OrganisationalUnit>(
    '/api/v1/organisational-units?limit=100',
  );
  const { busyKey, run } = useRowAction();
  const [creating, setCreating] = useState(false);
  const [aggUnitId, setAggUnitId] = useState('');
  const [aggregate, setAggregate] = useState<{
    unlocked: boolean;
    expectedMinor: number | null;
    receivedMinor: number | null;
    outstandingMinor: number | null;
    partnerCount: number | null;
    threshold: number;
    currency: string;
    message: string | null;
  } | null>(null);

  const unitById = useMemo(
    () => Object.fromEntries(units.items.map((u) => [u.id, u])),
    [units.items],
  );

  const pending = partnerships.items.filter((p) => p.status === 'pending');
  const active = partnerships.items.filter((p) => p.status === 'active');

  const decide = async (
    id: string,
    action: 'approve' | 'reject',
  ): Promise<void> => {
    const ok = await run(
      `${id}:${action}`,
      () =>
        apiFetch(`/api/v1/partnerships/${id}/decide`, {
          method: 'POST',
          json: { action },
        }),
      {
        success:
          action === 'approve'
            ? tf('partnershipApproved')
            : tf('partnershipRejected'),
        failure: tf('couldNotDecidePartnership'),
      },
    );
    if (ok) void partnerships.reload();
  };

  const loadAggregate = async (unitId: string): Promise<void> => {
    setAggUnitId(unitId);
    if (!unitId) {
      setAggregate(null);
      return;
    }
    try {
      const res = await apiFetch<{
        unlocked: boolean;
        expectedMinor: number | null;
        receivedMinor: number | null;
        outstandingMinor: number | null;
        partnerCount: number | null;
        threshold: number;
        currency: string;
        message: string | null;
      }>(
        `/api/v1/partnerships/aggregates?organisationalUnitId=${encodeURIComponent(unitId)}`,
      );
      setAggregate(res);
    } catch {
      setAggregate(null);
    }
  };

  if (!confidential && !canAggregate) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('partnerships')} lede={t('partnershipsLede')} />
        <Panel title={tf('partnershipsPrivateTitle')}>
          <p className="text-sm text-muted-foreground px-5 py-4">
            {tf('partnershipsPrivateBody')}
          </p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('partnerships')}
        lede={t('partnershipsLede')}
        actions={
          confidential ? (
            <Button iconLeft="plus" onClick={() => setCreating(true)}>
              {tf('newPartnership')}
            </Button>
          ) : null
        }
      />

      <p className="text-sm text-muted-foreground">{tf('partnershipPrivacyHint')}</p>

      {canAggregate ? (
        <Panel title={tf('ministryAggregates')} subtitle={tf('ministryAggregatesHint')}>
          <div className="flex flex-col gap-3 px-5 py-4">
            <Field label={tf('ministry')}>
              <Select
                value={aggUnitId}
                onChange={(e) => void loadAggregate(e.target.value)}
              >
                <option value="">{tf('chooseMinistry')}</option>
                {units.items.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
            {aggregate ? (
              aggregate.unlocked || confidential ? (
                <div className="grid gap-3 sm:grid-cols-3 text-sm">
                  <div>
                    <div className="text-muted-foreground">{tf('partners')}</div>
                    <div className="font-semibold">{aggregate.partnerCount ?? '—'}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">{tf('expectedCommit')}</div>
                    <div className="font-semibold tabular-nums">
                      {aggregate.expectedMinor == null
                        ? '—'
                        : formatMoney(aggregate.expectedMinor, aggregate.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">{tf('receivedVerified')}</div>
                    <div className="font-semibold tabular-nums">
                      {aggregate.receivedMinor == null
                        ? '—'
                        : formatMoney(aggregate.receivedMinor, aggregate.currency)}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{aggregate.message}</p>
              )
            ) : null}
          </div>
        </Panel>
      ) : null}

      {confidential ? (
        <>
          <Panel
            title={tf('pendingPartnerships')}
            subtitle={tf('shownCount', { count: pending.length })}
            flush
          >
            <ListState
              loading={partnerships.loading}
              error={partnerships.error}
              forbidden={partnerships.forbidden}
              isEmpty={pending.length === 0}
              onRetry={() => void partnerships.reload()}
              empty={{
                icon: 'hand',
                title: tf('noPendingPartnerships'),
                description: tf('noPendingPartnershipsBody'),
              }}
            >
              <TableWrap>
                <Table>
                  <THead>
                    <TR noHover>
                      <TH>{tf('ministry')}</TH>
                      <TH>{tf('amount')}</TH>
                      <TH>{tf('frequency')}</TH>
                      <TH>{tf('person')}</TH>
                      <TH>{tf('actions')}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {pending.map((p) => (
                      <TR key={p.id}>
                        <TD>{unitById[p.organisationalUnitId]?.name ?? '—'}</TD>
                        <TD className="tabular-nums">
                          {formatMoney(p.amountMinor, p.currency)}
                        </TD>
                        <TD>{tf(`freq_${p.frequency}` as 'freq_monthly')}</TD>
                        <TD className="font-mono text-xs">
                          {p.personId.slice(0, 8)}…
                        </TD>
                        <TD>
                          {canApprove ? (
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                loading={busyKey === `${p.id}:approve`}
                                disabled={busyKey !== null}
                                onClick={() => void decide(p.id, 'approve')}
                              >
                                {tf('approve')}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                loading={busyKey === `${p.id}:reject`}
                                disabled={busyKey !== null}
                                onClick={() => void decide(p.id, 'reject')}
                              >
                                {tf('reject')}
                              </Button>
                            </div>
                          ) : null}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </ListState>
          </Panel>

          <Panel
            title={tf('activePartnerships')}
            subtitle={tf('shownCount', { count: active.length })}
            flush
          >
            <ListState
              loading={partnerships.loading}
              error={partnerships.error}
              forbidden={partnerships.forbidden}
              isEmpty={active.length === 0}
              onRetry={() => void partnerships.reload()}
              empty={{
                icon: 'hand',
                title: tf('noActivePartnerships'),
                description: tf('noActivePartnershipsBody'),
              }}
            >
              <TableWrap>
                <Table>
                  <THead>
                    <TR noHover>
                      <TH>{tf('ministry')}</TH>
                      <TH>{tf('amount')}</TH>
                      <TH>{tf('frequency')}</TH>
                      <TH>{tf('starts')}</TH>
                      <TH>{tf('status')}</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {active.map((p) => (
                      <TR key={p.id}>
                        <TD>{unitById[p.organisationalUnitId]?.name ?? '—'}</TD>
                        <TD className="tabular-nums">
                          {formatMoney(p.amountMinor, p.currency)}
                        </TD>
                        <TD>{tf(`freq_${p.frequency}` as 'freq_monthly')}</TD>
                        <TD>{formatDate(p.startsOn)}</TD>
                        <TD>
                          <StatusPill tone="success" hideDot>
                            {tf('statusActive')}
                          </StatusPill>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </ListState>
          </Panel>

          {canVerify ? <PendingContributionsPanel /> : null}
        </>
      ) : null}

      {creating ? (
        <CreatePartnershipDialog
          units={units.items}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void partnerships.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function PendingContributionsPanel(): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const contributions = useApiList<Contribution>(
    '/api/v1/partnerships/contributions/pending',
  );
  const { busyKey, run } = useRowAction();

  const decide = async (
    id: string,
    action: 'verify' | 'reject',
  ): Promise<void> => {
    let reason: string | undefined;
    if (action === 'reject') {
      const entered = window.prompt(tf('rejectContributionReasonPrompt'));
      if (entered === null) return;
      reason = entered.trim();
      if (!reason) {
        window.alert(tf('rejectContributionReasonRequired'));
        return;
      }
    }
    const ok = await run(
      `${id}:${action}`,
      () =>
        apiFetch(`/api/v1/partnerships/contributions/${id}/decide`, {
          method: 'POST',
          json: { action, ...(reason ? { reason } : {}) },
        }),
      {
        success:
          action === 'verify'
            ? tf('contributionVerified')
            : tf('contributionRejected'),
        failure: tf('couldNotDecideContribution'),
      },
    );
    if (ok) void contributions.reload();
  };

  return (
    <Panel
      title={tf('contributionVerification')}
      subtitle={tf('contributionVerificationHint')}
      flush
    >
      <ListState
        loading={contributions.loading}
        error={contributions.error}
        forbidden={contributions.forbidden}
        isEmpty={contributions.items.length === 0}
        onRetry={() => void contributions.reload()}
        empty={{
          icon: 'check-circle',
          title: tf('noPendingContributions'),
          description: tf('noPendingContributionsBody'),
        }}
      >
        <TableWrap>
          <Table>
            <THead>
              <TR noHover>
                <TH>{tf('amount')}</TH>
                <TH>{tf('date')}</TH>
                <TH>{tf('reference')}</TH>
                <TH>{tf('source')}</TH>
                <TH>{tf('actions')}</TH>
              </TR>
            </THead>
            <TBody>
              {contributions.items.map((c) => (
                <TR key={c.id}>
                  <TD className="tabular-nums">
                    {formatMoney(c.amountMinor, c.currency)}
                  </TD>
                  <TD>{formatDate(c.paidOn)}</TD>
                  <TD className="text-sm text-muted-foreground">
                    {c.reference ?? '—'}
                  </TD>
                  <TD>{c.source}</TD>
                  <TD>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        loading={busyKey === `${c.id}:verify`}
                        disabled={busyKey !== null}
                        onClick={() => void decide(c.id, 'verify')}
                      >
                        {tf('verify')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={busyKey === `${c.id}:reject`}
                        disabled={busyKey !== null}
                        onClick={() => void decide(c.id, 'reject')}
                      >
                        {tf('reject')}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      </ListState>
    </Panel>
  );
}

function CreatePartnershipDialog({
  units,
  onClose,
  onCreated,
}: {
  units: OrganisationalUnit[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [unitId, setUnitId] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<string>('monthly');
  const [startsOn, setStartsOn] = useState(todayLocalIso);
  const [personId, setPersonId] = useState('');

  return (
    <FormDialog
      title={tf('newPartnershipTitle')}
      description={tf('newPartnershipDesc')}
      submitLabel={tf('savePartnership')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!unitId) e.organisationalUnitId = tf('chooseMinistry');
        if (toMinorUnits(amount) === null) e.amountMinor = tf('amountGreaterThanZero');
        if (!personId.trim()) e.personId = tf('personIdRequired');
        if (!startsOn) e.startsOn = tf('chooseDate');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/partnerships', {
          method: 'POST',
          json: {
            organisationalUnitId: unitId,
            amountMinor: toMinorUnits(amount),
            frequency,
            startsOn,
            personId: personId.trim(),
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('ministry')} required error={errors.organisationalUnitId}>
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">{tf('chooseMinistry')}</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('personId')} required error={errors.personId}>
            <Input
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              placeholder="uuid"
            />
          </Field>
          <Field label={tf('amount')} required error={errors.amountMinor}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={tf('frequency')}>
            <Select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {tf(`freq_${f}` as 'freq_monthly')}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('starts')} required error={errors.startsOn}>
            <Input
              type="date"
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
