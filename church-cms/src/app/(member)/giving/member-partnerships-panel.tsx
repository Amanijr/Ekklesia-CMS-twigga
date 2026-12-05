'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Panel,
  Select,
  StatusPill,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog } from '@/app/(admin)/_components/kit';
import { asList } from '../_shared/as-list';
import { formatMoney } from '../_shared/formatters';

interface Partnership {
  id: string;
  organisationalUnitId: string;
  amountMinor: number;
  currency: string;
  frequency: string;
  status: string;
  startsOn: string;
}

interface DueItem {
  id: string;
  dueOn: string;
  amountMinor: number;
  currency: string;
  status: string;
  periodKey: string;
}

interface Unit {
  id: string;
  name: string;
}

export function MemberPartnershipsPanel(): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const { push } = useToast();
  const [items, setItems] = useState<Partnership[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [duesByPartnership, setDuesByPartnership] = useState<
    Record<string, DueItem[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [requestOpen, setRequestOpen] = useState(false);
  const [payFor, setPayFor] = useState<Partnership | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, u] = await Promise.all([
        apiFetch<Partnership[] | { data: Partnership[] }>(
          '/api/v1/partnerships?mine=1&limit=50',
        ),
        apiFetch<Unit[] | { data: Unit[] }>(
          '/api/v1/organisational-units?limit=100',
        ),
      ]);
      const partnerships = asList(p);
      setItems(partnerships);
      setUnits(asList(u));
      const active = partnerships.filter((x) => x.status === 'active' || x.status === 'paused');
      const dueEntries = await Promise.all(
        active.map(async (x) => {
          try {
            const res = await apiFetch<DueItem[] | { data: DueItem[] }>(
              `/api/v1/partnerships/${x.id}/due-items?limit=6`,
            );
            return [x.id, asList(res)] as const;
          } catch {
            return [x.id, []] as const;
          }
        }),
      );
      setDuesByPartnership(Object.fromEntries(dueEntries));
    } catch {
      setItems([]);
      setDuesByPartnership({});
    } finally {
      setLoading(false);
    }
  }, []);

  useLoadEffect(load);

  const unitName = (id: string) =>
    units.find((u) => u.id === id)?.name ?? t('myPartnerships');

  const statusLabel = (status: string) => {
    if (status === 'active') return t('partnershipActive');
    if (status === 'rejected') return t('partnershipRejected');
    if (status === 'paused') return t('partnershipPaused');
    if (status === 'ended') return t('partnershipEnded');
    return t('partnershipPending');
  };

  const setStatus = async (
    p: Partnership,
    status: 'active' | 'paused' | 'ended',
  ): Promise<void> => {
    if (statusBusyId) return;
    setStatusBusyId(p.id);
    try {
      await apiFetch(`/api/v1/partnerships/${p.id}/status`, {
        method: 'POST',
        json: { status },
      });
      push({
        tone: 'success',
        title: t('partnershipStatusUpdated'),
        message: statusLabel(status),
      });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        title: t('partnershipStatusFailed'),
        message: err instanceof Error ? err.message : t('connection'),
      });
    } finally {
      setStatusBusyId(null);
    }
  };

  return (
    <Panel
      title={t('myPartnerships')}
      subtitle={t('myPartnershipsSubtitle')}
      actions={
        <Button size="sm" variant="secondary" onClick={() => setRequestOpen(true)}>
          {t('requestPartnership')}
        </Button>
      }
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">{t('connection')}</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon="hand"
          tone="gold"
          title={t('noPartnershipsYet')}
          description={t('noPartnershipsBody')}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  {unitName(p.organisationalUnitId)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {formatMoney(p.amountMinor, p.currency)} · {p.frequency}
                </p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <StatusPill
                  tone={
                    p.status === 'active'
                      ? 'success'
                      : p.status === 'rejected' || p.status === 'ended'
                        ? 'danger'
                        : 'pending'
                  }
                  hideDot
                >
                  {statusLabel(p.status)}
                </StatusPill>
                {p.status === 'active' ? (
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setPayFor(p)}>
                      {t('recordPayment')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={statusBusyId === p.id}
                      disabled={statusBusyId !== null}
                      onClick={() => void setStatus(p, 'paused')}
                    >
                      {t('pausePartnership')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={statusBusyId === p.id}
                      disabled={statusBusyId !== null}
                      onClick={() => void setStatus(p, 'ended')}
                    >
                      {t('endPartnership')}
                    </Button>
                  </div>
                ) : null}
                {p.status === 'paused' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={statusBusyId === p.id}
                    disabled={statusBusyId !== null}
                    onClick={() => void setStatus(p, 'active')}
                  >
                    {t('resumePartnership')}
                  </Button>
                ) : null}
              </div>
              {(duesByPartnership[p.id] ?? []).length > 0 ? (
                <div className="basis-full mt-2 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">{t('upcomingDues')}</p>
                  <ul className="mt-1 space-y-0.5">
                    {(duesByPartnership[p.id] ?? [])
                      .filter((d) => d.status === 'open' || d.status === 'partial')
                      .slice(0, 3)
                      .map((d) => (
                        <li key={d.id} className="tabular-nums">
                          {d.dueOn} · {formatMoney(d.amountMinor, d.currency)} ·{' '}
                          {d.status}
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {requestOpen ? (
        <RequestPartnershipDialog
          units={units}
          onClose={() => setRequestOpen(false)}
          onCreated={() => {
            setRequestOpen(false);
            push({
              tone: 'success',
              title: t('requestPartnership'),
              message: t('partnershipPending'),
            });
            void load();
          }}
        />
      ) : null}

      {payFor ? (
        <RecordPaymentDialog
          partnership={payFor}
          onClose={() => setPayFor(null)}
          onCreated={() => {
            setPayFor(null);
            push({
              tone: 'success',
              title: t('paymentRecorded'),
              message: t('paymentRecordedBody'),
            });
          }}
        />
      ) : null}
    </Panel>
  );
}

function RequestPartnershipDialog({
  units,
  onClose,
  onCreated,
}: {
  units: Unit[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const [unitId, setUnitId] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [startsOn, setStartsOn] = useState(
    () => new Date().toISOString().slice(0, 10),
  );

  return (
    <FormDialog
      title={t('requestPartnership')}
      description={t('myPartnershipsSubtitle')}
      submitLabel={t('requestPartnership')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!unitId) e.organisationalUnitId = 'Required';
        const n = Number(amount);
        if (!Number.isFinite(n) || n <= 0) e.amountMinor = 'Required';
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/partnerships', {
          method: 'POST',
          json: {
            organisationalUnitId: unitId,
            amountMinor: Math.round(Number(amount) * 100),
            frequency,
            startsOn,
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label="Ministry" required error={errors.organisationalUnitId}>
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">Select</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount" required error={errors.amountMinor}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Frequency">
            <Select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
            >
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annually">Annually</option>
            </Select>
          </Field>
          <Field label="Starts">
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

function RecordPaymentDialog({
  partnership,
  onClose,
  onCreated,
}: {
  partnership: Partnership;
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const [amount, setAmount] = useState(
    String(partnership.amountMinor / 100),
  );
  const [paidOn, setPaidOn] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [reference, setReference] = useState('');

  return (
    <FormDialog
      title={t('recordPayment')}
      description={t('paymentRecordedBody')}
      submitLabel={t('recordPayment')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        const n = Number(amount);
        if (!Number.isFinite(n) || n <= 0) e.amountMinor = 'Required';
        return e;
      }}
      onSubmit={async () => {
        await apiFetch(`/api/v1/partnerships/${partnership.id}/contributions`, {
          method: 'POST',
          json: {
            amountMinor: Math.round(Number(amount) * 100),
            paidOn,
            ...(reference.trim() ? { reference: reference.trim() } : {}),
            paymentMethod: 'mobile_money',
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label="Amount" required error={errors.amountMinor}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Paid on">
            <Input
              type="date"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
            />
          </Field>
          <Field label="Reference">
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
