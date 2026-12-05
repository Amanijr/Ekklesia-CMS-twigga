'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState } from '../../_components/kit';
import { formatDateTime, titleCase } from '../../_lib/format';

interface ServiceRequest {
  id: string;
  serviceType: string;
  status: string;
  title: string | null;
  body: string | null;
  memberNote: string | null;
  preferredTiming: string | null;
  visitKind: string | null;
  aidKind: string | null;
  amountMinor: number | null;
  currency: string | null;
  offeredSlots: unknown[];
  scheduledStartsAt: string | null;
  linkedExpenseId: string | null;
  createdAt: string;
}

type FilterType = 'all' | string;

export function CareClient(): React.ReactElement {
  const t = useTranslations('AdminCare');
  const { push } = useToast();
  const [type, setType] = useState<FilterType>('all');
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [offering, setOffering] = useState<ServiceRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (type !== 'all') params.set('type', type);
      params.set('limit', '100');
      const res = await apiFetch<{ data: ServiceRequest[] }>(
        `/api/v1/pastoral/service-requests?${params.toString()}`,
      );
      setItems(res.data ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('loadError');
      if (msg.toLowerCase().includes('forbidden') || msg.includes('403')) {
        setForbidden(true);
      }
      setError(msg);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [status, type, t]);
  useLoadEffect(load);

  const run = async (
    id: string,
    path: string,
    body?: Record<string, unknown>,
    success?: string,
  ): Promise<void> => {
    setBusyId(id);
    try {
      await apiFetch(`/api/v1/pastoral/service-requests/${id}/${path}`, {
        method: 'POST',
        json: body ?? {},
      });
      push({ tone: 'success', title: success ?? t('saved'), message: '' });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        title: t('actionFailed'),
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('title')} lede={t('lede')} />

      <div className="flex flex-wrap gap-3">
        <Field label={t('filterType')}>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">{t('allTypes')}</option>
            <option value="pastoral_appointment">{t('type_pastoral_appointment')}</option>
            <option value="marriage_counselling">{t('type_marriage_counselling')}</option>
            <option value="counselling">{t('type_counselling')}</option>
            <option value="child_dedication">{t('type_child_dedication')}</option>
            <option value="baptism_enquiry">{t('type_baptism_enquiry')}</option>
            <option value="visitation">{t('type_visitation')}</option>
            <option value="bereavement_support">{t('type_bereavement_support')}</option>
            <option value="membership_transfer_letter">
              {t('type_membership_transfer_letter')}
            </option>
            <option value="introduction_letter">{t('type_introduction_letter')}</option>
            <option value="volunteer_interest">{t('type_volunteer_interest')}</option>
            <option value="testimony">{t('type_testimony')}</option>
            <option value="financial_aid">{t('type_financial_aid')}</option>
          </Select>
        </Field>
        <Field label={t('filterStatus')}>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">{t('status_pending')}</option>
            <option value="pending_department">{t('status_pending_department')}</option>
            <option value="offered">{t('status_offered')}</option>
            <option value="awaiting_finance">{t('status_awaiting_finance')}</option>
            <option value="approved">{t('status_approved')}</option>
            <option value="scheduled">{t('status_scheduled')}</option>
            <option value="acknowledged">{t('status_acknowledged')}</option>
            <option value="ready">{t('status_ready')}</option>
            <option value="declined">{t('status_declined')}</option>
            <option value="completed">{t('status_completed')}</option>
          </Select>
        </Field>
        <div className="flex items-end">
          <Link
            href="/admin/finance/aid"
            className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground hover:bg-surface-muted focus-ring"
          >
            {t('financeAidLink')}
          </Link>
        </div>
      </div>

      <Panel title={t('inbox')} subtitle={t('inboxSubtitle')} flush>
        <ListState
          loading={loading}
          error={error}
          forbidden={forbidden}
          isEmpty={items.length === 0}
          onRetry={() => void load()}
          empty={{ icon: 'check-circle', title: t('empty') }}
        >
          <ul className="divide-y divide-border">
            {items.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">
                      {t(`type_${r.serviceType}` as 'type_pastoral_appointment')}
                    </p>
                    <StatusPill tone="pending">{titleCase(r.status)}</StatusPill>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(r.createdAt)}
                  </p>
                  {r.title ? (
                    <p className="mt-1 text-sm text-foreground">{r.title}</p>
                  ) : null}
                  <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
                    {r.body ?? r.memberNote}
                  </p>
                  {r.aidKind && r.amountMinor != null ? (
                    <p className="mt-1 text-sm tabular-nums text-foreground">
                      {r.aidKind} · {(r.amountMinor / 100).toLocaleString()}{' '}
                      {r.currency}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {r.status === 'pending' &&
                  [
                    'pastoral_appointment',
                    'marriage_counselling',
                    'counselling',
                    'child_dedication',
                  ].includes(r.serviceType) ? (
                    <Button
                      size="sm"
                      disabled={busyId !== null}
                      onClick={() => setOffering(r)}
                    >
                      {t('offerSlots')}
                    </Button>
                  ) : null}
                  {r.status === 'pending' &&
                  [
                    'baptism_enquiry',
                    'visitation',
                    'bereavement_support',
                    'volunteer_interest',
                  ].includes(r.serviceType) ? (
                    <Button
                      size="sm"
                      loading={busyId === r.id}
                      onClick={() => void run(r.id, 'acknowledge', {}, t('acknowledged'))}
                    >
                      {t('acknowledge')}
                    </Button>
                  ) : null}
                  {(r.status === 'pending' || r.status === 'acknowledged') &&
                  [
                    'testimony',
                    'membership_transfer_letter',
                    'introduction_letter',
                  ].includes(r.serviceType) ? (
                    <Button
                      size="sm"
                      loading={busyId === r.id}
                      onClick={() => void run(r.id, 'approve', {}, t('approved'))}
                    >
                      {t('approve')}
                    </Button>
                  ) : null}
                  {r.status === 'approved' && r.serviceType === 'testimony' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === r.id}
                      onClick={() =>
                        void run(r.id, 'mark-presented', {}, t('presented'))
                      }
                    >
                      {t('markPresented')}
                    </Button>
                  ) : null}
                  {r.status === 'pending_department' &&
                  r.serviceType === 'financial_aid' ? (
                    <>
                      <Button
                        size="sm"
                        loading={busyId === r.id}
                        onClick={() =>
                          void run(
                            r.id,
                            'department-decide',
                            { action: 'approve' },
                            t('sentToFinance'),
                          )
                        }
                      >
                        {t('approveToFinance')}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyId === r.id}
                        onClick={() =>
                          void run(
                            r.id,
                            'department-decide',
                            { action: 'decline' },
                            t('declined'),
                          )
                        }
                      >
                        {t('decline')}
                      </Button>
                    </>
                  ) : null}
                  {['pending', 'offered', 'acknowledged'].includes(r.status) ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === r.id}
                      onClick={() => void run(r.id, 'decline', {}, t('declined'))}
                    >
                      {t('decline')}
                    </Button>
                  ) : null}
                  {r.status === 'acknowledged' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === r.id}
                      onClick={() => void run(r.id, 'complete', {}, t('completed'))}
                    >
                      {t('complete')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </ListState>
      </Panel>

      {offering ? (
        <OfferSlotsDialog
          onClose={() => setOffering(null)}
          onSubmit={async (slots) => {
            await apiFetch(
              `/api/v1/pastoral/service-requests/${offering.id}/offer`,
              { method: 'POST', json: { slots } },
            );
            setOffering(null);
            push({ tone: 'success', title: t('slotsOffered'), message: '' });
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function OfferSlotsDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (
    slots: Array<{ startsAt: string; endsAt?: string }>,
  ) => Promise<void>;
}): React.ReactElement {
  const t = useTranslations('AdminCare');
  const [slot1, setSlot1] = useState('');
  const [slot2, setSlot2] = useState('');
  const [slot3, setSlot3] = useState('');

  return (
    <FormDialog
      title={t('offerSlotsTitle')}
      description={t('offerSlotsDesc')}
      submitLabel={t('offerSlots')}
      size="sm"
      onClose={onClose}
      validate={(): Record<string, string> =>
        slot1.trim() ? {} : { slot1: t('atLeastOneSlot') }
      }
      onSubmit={async () => {
        const slots = [slot1, slot2, slot3]
          .map((s) => s.trim())
          .filter(Boolean)
          .map((local) => ({
            startsAt: new Date(local).toISOString(),
          }));
        await onSubmit(slots);
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-3">
          <Field label={t('slot1')} required error={errors.slot1}>
            <Input
              type="datetime-local"
              value={slot1}
              onChange={(e) => setSlot1(e.target.value)}
            />
          </Field>
          <Field label={t('slot2')}>
            <Input
              type="datetime-local"
              value={slot2}
              onChange={(e) => setSlot2(e.target.value)}
            />
          </Field>
          <Field label={t('slot3')}>
            <Input
              type="datetime-local"
              value={slot3}
              onChange={(e) => setSlot3(e.target.value)}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
