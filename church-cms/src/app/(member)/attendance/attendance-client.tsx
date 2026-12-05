'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  Card,
  CardSubtitle,
  CardTitle,
  Dialog,
  DialogFooter,
  EmptyState,
  Field,
  Metric,
  PageHeader,
  Panel,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
  type StatusTone,
  buttonClassName,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { MyAttendance } from '../_shared/api-types';
import { formatServiceDate } from '../_shared/formatters';

type CalendarEntry = MyAttendance['calendar'][number];
type RequestedPresence = 'present' | 'absent' | 'late';

export function AttendanceClient(): React.ReactElement {
  const t = useTranslations('MemberAttendance');
  const [data, setData] = useState<MyAttendance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [correcting, setCorrecting] = useState<CalendarEntry | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<MyAttendance>('/api/v1/attendance/me')
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) {
          setForbidden(true);
        } else if (e instanceof ApiError) {
          setError(e.message);
        } else {
          setError(t('connection'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const bandCopy = useMemo(() => bandNarrative(data?.band, t), [data?.band, t]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('title')}
        lede={t('lede')}
        actions={
          <Link
            href="/attendance/family"
            className={buttonClassName({ variant: 'secondary', size: 'sm' })}
          >
            {t('familyAwayLink')}
          </Link>
        }
      />

      {loading ? (
        <AttendanceSkeleton />
      ) : forbidden ? (
        <EmptyState
          icon="calendar-check"
          tone="sky"
          title={t('notTracked')}
          description={t('notTrackedBody')}
        />
      ) : error ? (
        <ErrorCard message={error} />
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric
              label={t('servicesHeld')}
              value={data.sessionsHeld.toString()}
              icon="calendar"
              tone="sky"
              hint={`${formatServiceDate(data.from)} – ${formatServiceDate(data.to)}`}
            />
            <Metric
              label={t('present')}
              value={data.presentCount.toString()}
              icon="check-circle"
              tone="sage"
            />
            <Metric
              label={t('attendanceRate')}
              value={data.rate !== null ? `${Math.round(data.rate * 100)}%` : '—'}
              icon="chart"
              tone="gold"
            />
          </div>

          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${bandCopy.toneClass}`}
              >
                <Icon name={bandCopy.icon} size={20} />
              </span>
              <div className="min-w-0">
                <CardTitle>{bandCopy.title}</CardTitle>
                <CardSubtitle>{bandCopy.message}</CardSubtitle>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t('bandHowItWorks')}
                </p>
                {data.noticeCount > 0 ? (
                  <p className="mt-2 inline-flex">
                    <Badge tone="lavender">
                      {data.noticeCount === 1
                        ? t('absenceNote', { count: data.noticeCount })
                        : t('absenceNotes', { count: data.noticeCount })}
                    </Badge>
                  </p>
                ) : null}
              </div>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    key: 'strong',
                    label: t('bandLabel_strong'),
                    hint: t('bandStrongHint'),
                  },
                  {
                    key: 'steady',
                    label: t('bandLabel_steady'),
                    hint: t('bandSteadyHint'),
                  },
                  {
                    key: 'light',
                    label: t('bandLabel_light'),
                    hint: t('bandLightHint'),
                  },
                  {
                    key: 'absent',
                    label: t('bandLabel_absent'),
                    hint: t('bandAbsentHint'),
                  },
                ] as const
              ).map((item) => (
                <li
                  key={item.key}
                  className={`rounded-md border border-border px-3 py-2 text-xs ${
                    data.band === item.key
                      ? 'border-[color:var(--ring)] bg-surface-muted'
                      : 'bg-surface'
                  }`}
                >
                  <span className="font-medium text-foreground">{item.label}</span>
                  <span className="mt-0.5 block text-muted-foreground">
                    {item.hint}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Panel
            title={t('serviceHistory')}
            subtitle={t('serviceHistorySubtitle')}
          >
            <div className="mb-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
              <LegendChip tone="success" label={t('statusPresent')} />
              <LegendChip tone="info" label={t('statusNotice')} />
              <LegendChip tone="neutral" label={t('statusAway')} />
            </div>
            {data.calendar.length === 0 ? (
              <EmptyState
                icon="calendar-check"
                tone="sky"
                title={t('noServices')}
                description={t('noServicesBody')}
              />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.calendar
                  .slice()
                  .reverse()
                  .slice(0, 24)
                  .map((entry) => (
                    <li
                      key={entry.sessionId}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${statusToneBg(entry.status)}`}
                        >
                          <Icon name={statusIcon(entry.status)} size={16} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {formatServiceDate(entry.serviceDate)}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {entry.eventTitle || t('serviceFallback')}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <StatusPill tone={statusPillTone(entry.status)}>
                          {statusLabel(entry.status, t)}
                        </StatusPill>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setCorrecting(entry)}
                        >
                          {t('requestCorrection')}
                        </Button>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>

          {correcting ? (
            <CorrectionDialog
              personId={data.personId}
              entry={correcting}
              onClose={() => setCorrecting(null)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function LegendChip({
  tone,
  label,
}: {
  tone: StatusTone;
  label: string;
}): React.ReactElement {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusPill tone={tone}>{label}</StatusPill>
    </span>
  );
}

function CorrectionDialog({
  personId,
  entry,
  onClose,
}: {
  personId: string;
  entry: CalendarEntry;
  onClose: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberAttendance');
  const { push } = useToast();
  const defaultPresence: RequestedPresence =
    entry.status === 'present' ? 'absent' : 'present';
  const [requestedPresence, setRequestedPresence] =
    useState<RequestedPresence>(defaultPresence);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setSending(true);
    setError(null);
    try {
      await apiFetch('/api/v1/attendance/correction-requests', {
        method: 'POST',
        json: {
          personId,
          sessionId: entry.sessionId,
          requestedPresence,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      push({
        tone: 'success',
        title: t('correctionSentTitle'),
        message: t('correctionSentBody'),
      });
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('correctionFail'));
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!sending) onClose();
      }}
      title={t('correctionTitle')}
      description={t('correctionDesc', {
        date: formatServiceDate(entry.serviceDate),
        event: entry.eventTitle || t('serviceFallback'),
      })}
      size="sm"
      sheetOnMobile
      footer={
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            {t('cancel')}
          </Button>
          <Button loading={sending} onClick={() => void submit()}>
            {t('submitCorrection')}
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
        <p className="text-sm text-muted-foreground">
          {t('correctionCurrent', {
            status: statusLabel(entry.status, t),
          })}
        </p>
        <Field label={t('requestedPresence')} required>
          <Select
            value={requestedPresence}
            onChange={(e) =>
              setRequestedPresence(e.target.value as RequestedPresence)
            }
            disabled={sending}
          >
            <option value="present">{t('presencePresent')}</option>
            <option value="late">{t('presenceLate')}</option>
            <option value="absent">{t('presenceAbsent')}</option>
          </Select>
        </Field>
        <Field label={t('correctionNote')} hint={t('correctionNoteHint')}>
          <Textarea
            data-autofocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1000}
            disabled={sending}
            placeholder={t('correctionNotePlaceholder')}
          />
        </Field>
      </div>
    </Dialog>
  );
}

function AttendanceSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton size="block" className="h-28 w-full" radius="md" />
        <Skeleton size="block" className="h-28 w-full" radius="md" />
        <Skeleton size="block" className="h-28 w-full" radius="md" />
      </div>
      <Skeleton size="block" className="h-40 w-full" radius="md" />
      <Skeleton size="block" className="h-72 w-full" radius="md" />
    </div>
  );
}

function ErrorCard({ message }: { message: string }): React.ReactElement {
  const t = useTranslations('MemberAttendance');
  return (
    <Card padding="lg" className="flex items-start gap-3">
      <Icon
        name="alert-circle"
        size={20}
        className="mt-0.5 text-[color:var(--danger-ink)]"
      />
      <div>
        <CardTitle>{t('loadFail')}</CardTitle>
        <CardSubtitle>{message}</CardSubtitle>
      </div>
    </Card>
  );
}

type AttendanceT = ReturnType<typeof useTranslations<'MemberAttendance'>>;

function bandNarrative(
  band: string | undefined,
  t: AttendanceT,
): {
  title: string;
  message: string;
  icon: Parameters<typeof Icon>[0]['name'];
  toneClass: string;
} {
  switch (band) {
    case 'strong':
      return {
        title: t('steady'),
        message: t('steadyBody'),
        icon: 'heart',
        toneClass: 'tone-sage',
      };
    case 'steady':
      return {
        title: t('rhythm'),
        message: t('rhythmBody'),
        icon: 'check-circle',
        toneClass: 'tone-sky',
      };
    case 'light':
      return {
        title: t('missed'),
        message: t('missedBody'),
        icon: 'heart',
        toneClass: 'tone-peach',
      };
    case 'absent':
      return {
        title: t('welcomeBack'),
        message: t('welcomeBackBody'),
        icon: 'alert',
        toneClass: 'tone-lavender',
      };
    default:
      return {
        title: t('yourAttendance'),
        message: t('defaultBody'),
        icon: 'calendar-check',
        toneClass: 'tone-sky',
      };
  }
}

function statusToneBg(status: 'present' | 'absent' | 'notice'): string {
  if (status === 'present') return 'tone-sage';
  if (status === 'notice') return 'tone-lavender';
  return 'bg-surface-muted text-muted-foreground';
}

function statusIcon(
  status: 'present' | 'absent' | 'notice',
): Parameters<typeof Icon>[0]['name'] {
  if (status === 'present') return 'check-circle';
  if (status === 'notice') return 'info';
  return 'minus';
}

function statusLabel(
  status: 'present' | 'absent' | 'notice',
  t: AttendanceT,
): string {
  if (status === 'present') return t('statusPresent');
  if (status === 'notice') return t('statusNotice');
  return t('statusAway');
}

function statusPillTone(status: 'present' | 'absent' | 'notice'): StatusTone {
  if (status === 'present') return 'success';
  if (status === 'notice') return 'info';
  return 'neutral';
}
