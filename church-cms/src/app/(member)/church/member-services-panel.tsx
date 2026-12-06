'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { FormDialog } from '@/app/(admin)/_components/kit';

type ServiceType =
  | 'pastoral_appointment'
  | 'marriage_counselling'
  | 'counselling'
  | 'child_dedication'
  | 'baptism_enquiry'
  | 'visitation'
  | 'bereavement_support'
  | 'membership_transfer_letter'
  | 'introduction_letter'
  | 'volunteer_interest'
  | 'testimony'
  | 'financial_aid';

interface Pastor {
  personId: string;
  displayName: string;
  roleCodes: string[];
}

interface Unit {
  id: string;
  name: string;
}

interface OfferedSlot {
  id: string;
  startsAt: string;
  endsAt?: string;
}

interface ServiceRequest {
  id: string;
  serviceType: ServiceType;
  status: string;
  title: string | null;
  body: string | null;
  memberNote: string | null;
  preferredTiming: string | null;
  visitKind: string | null;
  letterPurpose: string | null;
  aidKind: string | null;
  amountMinor: number | null;
  currency: string | null;
  offeredSlots: OfferedSlot[];
  scheduledStartsAt: string | null;
  googleCalendarUrl?: string;
}

interface HubPayload {
  catalogue: {
    requests: Array<{ id: ServiceType; family: string; kind: string }>;
    shortcuts: Array<{
      id: string;
      href: string | null;
      comingSoon?: boolean;
      kind: string;
    }>;
  };
  pastors: Pastor[];
  units: Unit[];
  myRequests: ServiceRequest[];
}

const STATUS_TONE: Record<string, 'pending' | 'success' | 'danger' | 'neutral' | 'info'> = {
  pending: 'pending',
  pending_department: 'pending',
  offered: 'info',
  scheduled: 'success',
  acknowledged: 'info',
  approved: 'success',
  ready: 'success',
  awaiting_finance: 'pending',
  presented: 'success',
  declined: 'danger',
  cancelled: 'neutral',
  completed: 'success',
};

export function MemberServicesPanel({
  gatheringSchedules,
}: {
  gatheringSchedules: React.ReactNode;
}): React.ReactElement {
  const t = useTranslations('MemberServices');
  const { push } = useToast();
  const [hub, setHub] = useState<HubPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<ServiceType | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<HubPayload>('/api/v1/member/services');
      setHub(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('loadError'));
      setHub(null);
    } finally {
      setLoading(false);
    }
  }, [t]);
  useLoadEffect(load);

  const typeLabel = (id: string): string => {
    try {
      return t(`type_${id}` as 'type_pastoral_appointment');
    } catch {
      return id;
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('gatheringTimes')}</h2>
        <div className="mt-3">{gatheringSchedules}</div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('requestAService')}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t('requestAServiceBody')}</p>
        {loading ? (
          <p className="mt-3 text-sm text-muted-foreground">{t('loading')}</p>
        ) : error ? (
          <EmptyState
            icon="alert"
            tone="peach"
            title={t('loadError')}
            description={error}
            action={
              <Button size="sm" variant="secondary" onClick={() => void load()}>
                {t('retry')}
              </Button>
            }
          />
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {(hub?.catalogue.requests ?? []).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setCreating(item.id)}
                  className="flex w-full items-start gap-3 rounded-2xl border border-border/70 bg-surface p-3.5 text-left transition-colors hover:border-foreground/15 hover:bg-surface-muted/40 focus-ring"
                >
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--brand-gold-tint)] text-[color:var(--brand-gold)]">
                    <Icon name="hand" size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {typeLabel(item.id)}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {t(`family_${item.family}` as 'family_appointment')}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('goTo')}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t('goToBody')}</p>
        <ul className="mt-3 flex flex-col gap-2">
          {(hub?.catalogue.shortcuts ?? []).map((s) => {
            const label = t(`shortcut_${s.id}` as 'shortcut_join_ministry');
            if (s.comingSoon || !s.href) {
              return (
                <li
                  key={s.id}
                  className="rounded-xl border border-dashed border-border px-3 py-2.5 text-sm text-muted-foreground"
                >
                  {label} — {t('comingSoon')}
                </li>
              );
            }
            return (
              <li key={s.id}>
                <Link
                  href={s.href}
                  className="flex items-center justify-between rounded-xl border border-border/70 bg-surface px-3 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted/50 focus-ring"
                >
                  {label}
                  <Icon name="chevron-right" size={16} />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-foreground">{t('myRequests')}</h2>
        {!hub || hub.myRequests.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t('myRequestsEmpty')}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {hub.myRequests.map((r) => (
              <RequestCard
                key={r.id}
                request={r}
                typeLabel={typeLabel}
                t={t}
                onChanged={() => void load()}
                onToast={(title, message, tone) =>
                  push({
                    tone: tone ?? 'info',
                    title,
                    message: message ?? '',
                  })
                }
              />
            ))}
          </ul>
        )}
      </section>

      {creating && hub ? (
        <CreateRequestDialog
          serviceType={creating}
          pastors={hub.pastors}
          units={hub.units}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
            push({ tone: 'success', title: t('submitted'), message: '' });
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function RequestCard({
  request: r,
  typeLabel,
  t,
  onChanged,
  onToast,
}: {
  request: ServiceRequest;
  typeLabel: (id: string) => string;
  t: ReturnType<typeof useTranslations<'MemberServices'>>;
  onChanged: () => void;
  onToast: (
    title: string,
    message?: string,
    tone?: 'success' | 'danger' | 'info',
  ) => void;
}): React.ReactElement {
  const [busy, setBusy] = useState(false);

  const cancel = async (): Promise<void> => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/member/service-requests/${r.id}/cancel`, {
        method: 'POST',
      });
      onToast(t('cancelled'), '');
      onChanged();
    } catch (err) {
      onToast(
        t('couldNotCancel'),
        err instanceof Error ? err.message : '',
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };

  const pick = async (slotId: string): Promise<void> => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/member/service-requests/${r.id}/pick-slot`, {
        method: 'POST',
        json: { slotId },
      });
      onToast(t('slotPicked'), '');
      onChanged();
    } catch (err) {
      onToast(
        t('couldNotPick'),
        err instanceof Error ? err.message : '',
        'danger',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-2xl border border-border/70 bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-foreground">
            {typeLabel(r.serviceType)}
          </p>
          {r.title || r.memberNote ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {r.title ?? r.memberNote}
            </p>
          ) : null}
        </div>
        <StatusPill tone={STATUS_TONE[r.status] ?? 'neutral'}>
          {t(`status_${r.status}` as 'status_pending')}
        </StatusPill>
      </div>

      {r.status === 'offered' && r.offeredSlots.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          <p className="text-xs font-medium text-foreground">{t('pickASlot')}</p>
          {r.offeredSlots.map((s) => (
            <li key={s.id}>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void pick(s.id)}
              >
                {new Date(s.startsAt).toLocaleString()}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {r.status === 'scheduled' && r.scheduledStartsAt ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <p className="w-full text-xs text-muted-foreground">
            {t('scheduledAt', {
              when: new Date(r.scheduledStartsAt).toLocaleString(),
            })}
          </p>
          <a
            href={`/api/v1/member/service-requests/${r.id}/calendar`}
            className="text-xs font-medium text-[color:var(--brand-gold)] underline"
          >
            {t('downloadIcs')}
          </a>
        </div>
      ) : null}

      {['pending', 'pending_department', 'offered', 'scheduled', 'awaiting_finance'].includes(
        r.status,
      ) ? (
        <div className="mt-3">
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void cancel()}
          >
            {t('cancelRequest')}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function CreateRequestDialog({
  serviceType,
  pastors,
  units,
  onClose,
  onCreated,
}: {
  serviceType: ServiceType;
  pastors: Pastor[];
  units: Unit[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberServices');
  const [assigneePersonId, setAssigneePersonId] = useState('');
  const [organisationalUnitId, setOrganisationalUnitId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [memberNote, setMemberNote] = useState('');
  const [preferredTiming, setPreferredTiming] = useState('');
  const [visitKind, setVisitKind] = useState('');
  const [letterPurpose, setLetterPurpose] = useState('');
  const [aidKind, setAidKind] = useState('');
  const [amount, setAmount] = useState('');

  const needsPastor = [
    'pastoral_appointment',
    'marriage_counselling',
    'counselling',
  ].includes(serviceType);

  return (
    <FormDialog
      title={t(`type_${serviceType}` as 'type_pastoral_appointment')}
      description={t(`desc_${serviceType}` as 'desc_pastoral_appointment')}
      submitLabel={t('submit')}
      size="md"
      onClose={onClose}
      onSubmit={async () => {
        const amountMinor = amount
          ? Math.round(Number(amount) * 100)
          : undefined;
        await apiFetch('/api/v1/member/service-requests', {
          method: 'POST',
          json: {
            serviceType,
            ...(assigneePersonId ? { assigneePersonId } : {}),
            ...(organisationalUnitId ? { organisationalUnitId } : {}),
            ...(title ? { title } : {}),
            ...(body ? { body } : {}),
            ...(memberNote ? { memberNote } : {}),
            ...(preferredTiming ? { preferredTiming } : {}),
            ...(visitKind ? { visitKind } : {}),
            ...(letterPurpose ? { letterPurpose } : {}),
            ...(aidKind ? { aidKind } : {}),
            ...(amountMinor ? { amountMinor, currency: 'TZS' } : {}),
          },
        });
        onCreated();
      }}
    >
      {() => (
        <div className="flex flex-col gap-3">
          {needsPastor ? (
            <Field label={t('choosePastor')} required>
              <Select
                value={assigneePersonId}
                onChange={(e) => setAssigneePersonId(e.target.value)}
              >
                <option value="">{t('choosePastorPlaceholder')}</option>
                {pastors.map((p) => (
                  <option key={p.personId} value={p.personId}>
                    {p.displayName}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {serviceType === 'volunteer_interest' ||
          serviceType === 'financial_aid' ? (
            <Field
              label={t('ministry')}
              required={serviceType === 'volunteer_interest'}
            >
              <Select
                value={organisationalUnitId}
                onChange={(e) => setOrganisationalUnitId(e.target.value)}
              >
                <option value="">{t('chooseMinistry')}</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {serviceType === 'testimony' ? (
            <>
              <Field label={t('titleOptional')}>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} />
              </Field>
              <Field label={t('testimonyBody')} required>
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={5}
                  maxLength={5000}
                />
              </Field>
            </>
          ) : null}
          {serviceType === 'visitation' ? (
            <Field label={t('visitKind')} required>
              <Select
                value={visitKind}
                onChange={(e) => setVisitKind(e.target.value)}
              >
                <option value="">{t('choose')}</option>
                <option value="hospital">{t('visit_hospital')}</option>
                <option value="home">{t('visit_home')}</option>
              </Select>
            </Field>
          ) : null}
          {serviceType === 'introduction_letter' ? (
            <Field label={t('letterPurpose')}>
              <Select
                value={letterPurpose}
                onChange={(e) => setLetterPurpose(e.target.value)}
              >
                <option value="">{t('choose')}</option>
                <option value="work">{t('purpose_work')}</option>
                <option value="school">{t('purpose_school')}</option>
                <option value="travel">{t('purpose_travel')}</option>
                <option value="other">{t('purpose_other')}</option>
              </Select>
            </Field>
          ) : null}
          {serviceType === 'financial_aid' ? (
            <>
              <Field label={t('aidKind')} required>
                <Select
                  value={aidKind}
                  onChange={(e) => setAidKind(e.target.value)}
                >
                  <option value="">{t('choose')}</option>
                  {(
                    [
                      'medical',
                      'school_fees',
                      'food',
                      'housing',
                      'funeral',
                      'other',
                    ] as const
                  ).map((k) => (
                    <option key={k} value={k}>
                      {t(`aid_${k}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('amountTzs')} required>
                <Input
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </Field>
            </>
          ) : null}
          {[
            'baptism_enquiry',
            'child_dedication',
            'marriage_counselling',
          ].includes(serviceType) ? (
            <Field label={t('preferredTiming')}>
              <Input
                value={preferredTiming}
                onChange={(e) => setPreferredTiming(e.target.value)}
              />
            </Field>
          ) : null}
          {serviceType !== 'testimony' ? (
            <Field
              label={
                serviceType === 'financial_aid' ? t('reason') : t('note')
              }
              required={
                serviceType === 'financial_aid' ||
                serviceType === 'membership_transfer_letter' ||
                serviceType === 'introduction_letter' ||
                serviceType === 'bereavement_support'
              }
            >
              <Textarea
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                rows={3}
                maxLength={2000}
              />
            </Field>
          ) : null}
        </div>
      )}
    </FormDialog>
  );
}
