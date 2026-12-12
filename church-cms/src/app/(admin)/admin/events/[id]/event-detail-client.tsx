'use client';

import { useTranslations } from 'next-intl';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { apiFetch, ApiError, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  buttonClassName,
  Card,
  CardHeader,
  CardTitle,
  PageHeader,
  Panel,
  Skeleton,
  StatusPill,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { EventRow, EventType } from '../../../_lib/api-types';
import { formatDate, formatDateTime, titleCase } from '../../../_lib/format';
import { asList } from '../../../_lib/list';
import type { AttendanceSession } from '../../attendance/attendance-types';
import { EditEventDialog } from '../edit-event-dialog';
import { PosterImage } from '../poster-image';
import { RegistrationsPanel } from './registrations-panel';

interface EventDetailClientProps {
  eventId: string;
}

export function EventDetailClient({
  eventId,
}: EventDetailClientProps): React.ReactElement {
  const te = useTranslations('AdminEvents');
  const router = useRouter();
  const { push: toast } = useToast();
  const [event, setEvent] = useState<EventRow | null>(null);
  const [types, setTypes] = useState<EventType[]>([]);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);

  const goCapture = useCallback(
    (sessionId?: string): void => {
      const params = new URLSearchParams({ eventId });
      if (sessionId) params.set('sessionId', sessionId);
      router.push(`/admin/attendance/capture?${params.toString()}`);
    },
    [eventId, router],
  );

  const loadSessions = useCallback(async (): Promise<void> => {
    setSessionsError(null);
    try {
      const payload = await apiFetch<
        AttendanceSession[] | { data: AttendanceSession[] }
      >(`/api/v1/events/${eventId}/attendance-sessions`);
      setSessions(asList(payload));
    } catch (err) {
      setSessions([]);
      setSessionsError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : te('unableLoadSessions'),
      );
    }
  }, [eventId, te]);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [data, typeList] = await Promise.all([
        apiFetch<EventRow>(`/api/v1/events/${eventId}`),
        apiFetch<EventType[]>('/api/v1/event-types'),
      ]);
      setEvent(data);
      setTypes(Array.isArray(typeList) ? typeList : []);
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : te('unableLoadEvent'),
      );
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [eventId, loadSessions, te]);

  useLoadEffect(load);

  /**
   * Ensure an open QR-capable session exists, then enter the capture workspace
   * (QR auto-issues there for qr_mixed / roll_call).
   */
  const ensureAttendanceQr = async (): Promise<void> => {
    if (qrBusy) return;
    setQrBusy(true);
    try {
      const openQr = sessions.find(
        (s) =>
          s.status === 'open' &&
          (s.mode === 'qr_mixed' || s.mode === 'roll_call'),
      );
      if (openQr) {
        goCapture(openQr.id);
        return;
      }
      const openAny = sessions.find((s) => s.status === 'open');
      if (openAny) {
        toast({ tone: 'warning', message: te('headcountExists') });
        goCapture(openAny.id);
        return;
      }
      const session = await apiFetch<AttendanceSession>(
        `/api/v1/events/${eventId}/attendance-sessions`,
        {
          method: 'POST',
          json: { mode: 'qr_mixed' },
        },
      );
      setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
      goCapture(session.id);
    } catch (err) {
      toast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : te('couldNotOpenQr'),
      });
    } finally {
      setQrBusy(false);
    }
  };

  if (loading && !event) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton size="heading" className="w-64" />
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <Skeleton size="block" className="aspect-[3/4] h-auto" />
          <div>
            <Skeleton size="line" className="w-1/3" />
            <Skeleton size="line" className="mt-2 w-1/2" />
            <Skeleton size="block" className="mt-4" />
          </div>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow={
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1 text-foreground hover:text-[color:var(--brand-gold-ink)]"
            >
              <Icon name="arrow-left" size={14} />
              {te('backToEvents')}
            </Link>
          }
          title={te('eventNotFound')}
          lede={error ?? te('eventNotFoundBody')}
          actions={
            <Link
              href="/admin/events"
              className={buttonClassName({ variant: 'secondary' })}
            >
              {te('backToList')}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-1 text-foreground hover:text-[color:var(--brand-gold-ink)]"
          >
            <Icon name="arrow-left" size={14} />
            {te('backToEvents')}
          </Link>
        }
        title={event.title}
        lede={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{formatDate(event.serviceDate)}</span>
            {event.eventTypeName ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{event.eventTypeName}</span>
              </>
            ) : null}
          </span>
        }
        actions={
          <>
            <Button
              variant="primary"
              iconLeft="calendar-check"
              loading={qrBusy}
              onClick={() => {
                void ensureAttendanceQr();
              }}
            >
              {qrBusy ? te('opening') : te('takeAttendance')}
            </Button>
            <Button
              variant="secondary"
              iconLeft="edit"
              onClick={() => setEditOpen(true)}
            >
              {te('edit')}
            </Button>
            <StatusPill tone={statusTone(event.status)}>
              {titleCase(event.status)}
            </StatusPill>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="self-start overflow-hidden rounded-card border border-border bg-surface">
          <div className="aspect-[3/4] w-full">
            <PosterImage
              url={event.posterUrl}
              alt={te('posterAlt', { title: event.title })}
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{te('details')}</CardTitle>
              <Badge tone="neutral">{titleCase(event.status)}</Badge>
            </CardHeader>
            <dl className="space-y-3 text-sm">
              <Row label={te('serviceDate')} value={formatDate(event.serviceDate)} />
              <Row
                label={te('startsAt')}
                value={event.startsAt ? formatDateTime(event.startsAt) : te('emDash')}
              />
              <Row
                label={te('endsAt')}
                value={event.endsAt ? formatDateTime(event.endsAt) : te('emDash')}
              />
              <Row
                label={te('type')}
                value={event.eventTypeName ?? event.eventTypeCode ?? te('emDash')}
              />
            </dl>
          </Card>

          <Panel title={te('description')}>
            {event.description ? (
              <p className="text-sm text-foreground whitespace-pre-wrap">
                {event.description}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {te('noDescription')}
              </p>
            )}
          </Panel>

          <Panel
            title={te('attendance')}
            subtitle={te('attendanceSubtitle')}
          >
            {sessionsError ? (
              <div
                role="alert"
                className="mb-3 rounded-md border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
              >
                {sessionsError}
              </div>
            ) : null}
            {sessions.length === 0 ? (
              <p className="mb-3 text-sm text-muted-foreground">
                {te('noSessionsYet')}
              </p>
            ) : (
              <ul className="mb-3 divide-y divide-border rounded-md border border-border">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        tone={s.status === 'open' ? 'info' : 'success'}
                      >
                        {titleCase(s.status)}
                      </StatusPill>
                      <span className="text-muted-foreground">
                        {titleCase(s.mode.replaceAll('_', ' '))}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {s.recordCount ?? 0}{' '}
                        {(s.recordCount ?? 0) === 1
                          ? te('recordOne')
                          : te('recordMany')}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => goCapture(s.id)}
                    >
                      {s.status === 'open'
                        ? te('continueSession')
                        : te('viewSession')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                iconLeft="calendar-check"
                loading={qrBusy}
                onClick={() => {
                  void ensureAttendanceQr();
                }}
              >
                {qrBusy ? te('opening') : te('takeAttendance')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => goCapture()}
              >
                {te('openSession')}
              </Button>
              <Link
                href="/admin/attendance"
                className={buttonClassName({ variant: 'secondary', size: 'sm' })}
              >
                {te('attendanceOverview')}
              </Link>
            </div>
          </Panel>

          <RegistrationsPanel eventId={event.id} />
        </div>
      </div>

      <EditEventDialog
        open={editOpen}
        event={event}
        types={types}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          setEvent(updated);
          setEditOpen(false);
        }}
      />
    </div>
  );
}

function Row({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.ReactElement {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value}</dd>
    </div>
  );
}

function statusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'cancelled':
      return 'danger';
    case 'scheduled':
      return 'info';
    default:
      return 'neutral';
  }
}
