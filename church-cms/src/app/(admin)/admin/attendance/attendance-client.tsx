'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  buttonClassName,
  EmptyState,
  Metric,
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
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { EventRow } from '../../_lib/api-types';
import { formatCount, formatDate, titleCase } from '../../_lib/format';
import { asList } from '../../_lib/list';
import { usePeopleNames } from '../../_lib/use-people-names';
import {
  type AttendanceCorrectionRequest,
  type AttendanceSession,
  localDateISO,
} from './attendance-types';
import { OpenSessionDialog } from './open-session-dialog';

interface LeadershipStatsEnvelope {
  people: Array<{
    personId: string;
    displayName: string;
    presentCount: number;
    sessionsHeld: number;
    rate: number | null;
    band: string;
    suggestedNudge?: 'congratulate' | 'encourage' | 'remind' | null;
  }>;
}

interface AbsenceNotice {
  id: string;
  personId: string;
  serviceDate: string;
  status: string;
}

/**
 * Attendance Today hub — open / continue / reopen sessions, then jump into
 * the capture workspace. Follow-up strip covers absences, corrections, leadership.
 */
export function AttendanceClient(): React.ReactElement {
  const ta = useTranslations('AdminAttendance');
  const t = useTranslations('AdminPages');
  const router = useRouter();
  const { push: toast } = useToast();

  const today = localDateISO();
  const [todayEvents, setTodayEvents] = useState<EventRow[]>([]);
  const [recentEvents, setRecentEvents] = useState<EventRow[]>([]);
  const [sessionsByEvent, setSessionsByEvent] = useState<
    Record<string, AttendanceSession[]>
  >({});
  const [stats, setStats] = useState<LeadershipStatsEnvelope | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequest[]>(
    [],
  );
  const [absenceCount, setAbsenceCount] = useState(0);
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openSessionOpen, setOpenSessionOpen] = useState(false);
  const [presetEventId, setPresetEventId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>(
    {},
  );
  const [reopeningId, setReopeningId] = useState<string | null>(null);

  const correctionNames = usePeopleNames(corrections.map((c) => c.personId));

  const loadSessionsFor = useCallback(
    async (events: EventRow[]): Promise<Record<string, AttendanceSession[]>> => {
      const results = await Promise.allSettled(
        events.map(async (ev) => {
          const payload = await apiFetch<
            AttendanceSession[] | { data: AttendanceSession[] }
          >(`/api/v1/events/${ev.id}/attendance-sessions`);
          return [ev.id, asList(payload)] as const;
        }),
      );
      const map: Record<string, AttendanceSession[]> = {};
      for (const result of results) {
        if (result.status === 'fulfilled') {
          const [id, sessions] = result.value;
          map[id] = sessions;
        }
      }
      return map;
    },
    [],
  );

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    setStatsError(null);
    try {
      const [todayList, recentList] = await Promise.all([
        apiFetch<EventRow[] | { data: EventRow[] }>(
          `/api/v1/events?from=${today}&to=${today}&limit=50`,
        ),
        apiFetch<EventRow[] | { data: EventRow[] }>('/api/v1/events?limit=12'),
      ]);
      const todayRows = asList(todayList);
      const recentRows = asList(recentList).filter(
        (ev) => !todayRows.some((t) => t.id === ev.id),
      );
      setTodayEvents(todayRows);
      setRecentEvents(recentRows);

      const all = [...todayRows, ...recentRows.slice(0, 8)];
      setSessionsByEvent(await loadSessionsFor(all));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : ta('unableLoad'),
      );
    } finally {
      setLoading(false);
    }

    try {
      const data = await apiFetch<LeadershipStatsEnvelope>(
        '/api/v1/attendance/stats/leadership?followUpOnly=true',
      );
      setStats(data);
    } catch (err) {
      setStats(null);
      setStatsError(
        err instanceof ApiError && err.status === 403
          ? ta('leadershipRequireRole')
          : err instanceof Error
            ? err.message
            : ta('leadershipUnavailable'),
      );
    }

    try {
      const corr = await apiFetch<
        AttendanceCorrectionRequest[] | { data: AttendanceCorrectionRequest[] }
      >('/api/v1/attendance/correction-requests?status=pending&limit=50');
      setCorrections(asList(corr));
    } catch {
      setCorrections([]);
    }

    try {
      const notices = await apiFetch<
        AbsenceNotice[] | { data: AbsenceNotice[] }
      >(`/api/v1/absence-notices?from=${today}&to=${today}&limit=100`);
      setAbsenceCount(asList(notices).length);
    } catch {
      setAbsenceCount(0);
    }
  }, [loadSessionsFor, ta, today]);

  useLoadEffect(load);

  const goCapture = (eventId: string, sessionId?: string): void => {
    const params = new URLSearchParams({ eventId });
    if (sessionId) params.set('sessionId', sessionId);
    router.push(`/admin/attendance/capture?${params.toString()}`);
  };

  const startOpenSession = (eventId?: string): void => {
    if (eventId) {
      goCapture(eventId);
      return;
    }
    setPresetEventId(null);
    setOpenSessionOpen(true);
  };

  const handleReopen = async (
    session: AttendanceSession,
  ): Promise<void> => {
    if (reopeningId) return;
    setReopeningId(session.id);
    try {
      const updated = await apiFetch<AttendanceSession>(
        `/api/v1/attendance-sessions/${session.id}/reopen`,
        { method: 'POST' },
      );
      setSessionsByEvent((prev) => {
        const list = prev[updated.eventId] ?? [];
        return {
          ...prev,
          [updated.eventId]: list.map((s) =>
            s.id === updated.id ? updated : s,
          ),
        };
      });
      toast({ tone: 'success', message: ta('sessionReopened') });
      goCapture(updated.eventId, updated.id);
    } catch (err) {
      toast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ta('couldNotReopen'),
      });
    } finally {
      setReopeningId(null);
    }
  };

  const resolveCorrection = async (
    id: string,
    action: 'approve' | 'reject',
  ): Promise<void> => {
    if (resolvingId) return;
    setResolvingId(id);
    try {
      const note = resolutionNotes[id]?.trim();
      await apiFetch(`/api/v1/attendance/correction-requests/${id}/resolve`, {
        method: 'POST',
        json: {
          action,
          ...(note ? { resolutionNote: note } : {}),
        },
      });
      setCorrections((prev) => prev.filter((c) => c.id !== id));
      toast({
        tone: 'success',
        message:
          action === 'approve'
            ? ta('correctionApproved')
            : ta('correctionRejected'),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ta('couldNotResolveCorrection'),
      });
    } finally {
      setResolvingId(null);
    }
  };

  const totals = aggregateTotals(sessionsByEvent);
  const followUpLeaders =
    stats?.people.filter(
      (p) => p.band === 'irregular' || p.band === 'missing',
    ) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('attendance')}
        lede={ta('hubLede')}
        actions={
          <>
            <Link
              href="/admin/attendance/absences"
              className={buttonClassName({ variant: 'secondary' })}
            >
              {ta('absenceNotices')}
            </Link>
            <Link
              href="/admin/attendance/corrections"
              className={buttonClassName({ variant: 'secondary' })}
            >
              {ta('corrections')}
            </Link>
            <Button
              variant="primary"
              iconLeft="calendar-check"
              onClick={() => startOpenSession()}
              disabled={todayEvents.length === 0 && recentEvents.length === 0}
            >
              {ta('recordAttendance')}
            </Button>
            <Link
              href="/admin/events"
              className={buttonClassName({ variant: 'secondary' })}
            >
              <Icon name="calendar" size={14} />
              {ta('openEvents')}
            </Link>
          </>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-md border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}

      <section aria-labelledby="attendance-follow-up">
        <h2 id="attendance-follow-up" className="sr-only">
          {ta('followUpStrip')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={ta('todayServices')}
            value={formatCount(todayEvents.length)}
            icon="calendar"
            tone="sky"
            hint={formatDate(today)}
          />
          <Metric
            label={ta('pendingCorrections')}
            value={formatCount(corrections.length)}
            icon="edit"
            tone="peach"
            hint={ta('resolveFromInbox')}
          />
          <Metric
            label={ta('todayAbsences')}
            value={formatCount(absenceCount)}
            icon="user"
            tone="lavender"
            hint={ta('viewAbsenceNotices')}
            href="/admin/attendance/absences"
          />
          <Metric
            label={ta('recentTotal')}
            value={formatCount(totals.total)}
            icon="users"
            tone="sage"
            hint={ta('allSessionsInView')}
          />
        </div>
      </section>

      <Panel
        title={ta('todayServices')}
        subtitle={ta('todayServicesSubtitle')}
      >
        {loading && todayEvents.length === 0 ? (
          <div className="space-y-3">
            <Skeleton size="block" />
            <Skeleton size="block" />
          </div>
        ) : todayEvents.length === 0 ? (
          <EmptyState
            icon="calendar-check"
            tone="sky"
            title={ta('noTodayServices')}
            description={ta('noTodayServicesBody')}
          />
        ) : (
          <EventSessionTable
            events={todayEvents}
            sessionsByEvent={sessionsByEvent}
            reopeningId={reopeningId}
            onOpen={(eventId) => startOpenSession(eventId)}
            onContinue={(eventId, sessionId) => goCapture(eventId, sessionId)}
            onView={(eventId, sessionId) => goCapture(eventId, sessionId)}
            onReopen={(session) => {
              void handleReopen(session);
            }}
            onCorrections={() => {
              document
                .getElementById('corrections-inbox')
                ?.scrollIntoView({ behavior: 'smooth' });
            }}
            labels={{
              event: ta('event'),
              sessions: ta('sessions'),
              action: ta('action'),
              openSession: ta('openSession'),
              continue: ta('continue'),
              view: ta('viewSession'),
              reopen: ta('reopenSession'),
              corrections: ta('corrections'),
              open: ta('open'),
              finalized: ta('finalized'),
              noSessions: ta('noSessionsYet'),
            }}
          />
        )}
      </Panel>

      {recentEvents.length > 0 ? (
        <Panel
          title={ta('recentServices')}
          subtitle={ta('recentServicesSubtitle')}
          linkHref="/admin/events"
        >
          <EventSessionTable
            events={recentEvents}
            sessionsByEvent={sessionsByEvent}
            reopeningId={reopeningId}
            showDate
            onOpen={(eventId) => startOpenSession(eventId)}
            onContinue={(eventId, sessionId) => goCapture(eventId, sessionId)}
            onView={(eventId, sessionId) => goCapture(eventId, sessionId)}
            onReopen={(session) => {
              void handleReopen(session);
            }}
            onCorrections={() => {
              document
                .getElementById('corrections-inbox')
                ?.scrollIntoView({ behavior: 'smooth' });
            }}
            labels={{
              event: ta('event'),
              sessions: ta('sessions'),
              action: ta('action'),
              openSession: ta('openSession'),
              continue: ta('continue'),
              view: ta('viewSession'),
              reopen: ta('reopenSession'),
              corrections: ta('corrections'),
              open: ta('open'),
              finalized: ta('finalized'),
              noSessions: ta('noSessionsYet'),
              date: ta('date'),
            }}
          />
        </Panel>
      ) : null}

      <Panel
        id="corrections-inbox"
        title={ta('correctionsInbox')}
        subtitle={ta('correctionsInboxSubtitle')}
      >
        {corrections.length === 0 ? (
          <EmptyState
            icon="check-circle"
            tone="sage"
            title={ta('noPendingCorrections')}
            description={ta('noPendingCorrectionsBody')}
          />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {corrections.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    <Link
                      href={`/admin/people/${c.personId}`}
                      className="hover:text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                    >
                      {correctionNames[c.personId] ?? ta('person')}
                    </Link>
                    <span className="text-muted-foreground">
                      {' · '}
                      {ta('requestedPresence', {
                        presence: titleCase(c.requestedPresence),
                      })}
                    </span>
                  </p>
                  {c.note ? (
                    <p className="mt-1 text-sm text-muted-foreground">{c.note}</p>
                  ) : null}
                  <div className="mt-2">
                    <Textarea
                      rows={2}
                      value={resolutionNotes[c.id] ?? ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({
                          ...prev,
                          [c.id]: e.target.value,
                        }))
                      }
                      placeholder={ta('resolutionNotePlaceholder')}
                      disabled={resolvingId === c.id}
                    />
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    loading={resolvingId === c.id}
                    onClick={() => {
                      void resolveCorrection(c.id, 'approve');
                    }}
                  >
                    {ta('approve')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={resolvingId === c.id}
                    onClick={() => {
                      void resolveCorrection(c.id, 'reject');
                    }}
                  >
                    {ta('reject')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const params = new URLSearchParams({
                        sessionId: c.sessionId,
                      });
                      router.push(
                        `/admin/attendance/capture?${params.toString()}`,
                      );
                    }}
                  >
                    {ta('viewSession')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title={ta('leadershipAttendance')}
        subtitle={ta('leadershipSubtitleNudge')}
        actions={
          stats && stats.people.length > 0 ? (
            <Button
              size="sm"
              variant={followUpOnly ? 'primary' : 'secondary'}
              aria-pressed={followUpOnly}
              onClick={() => setFollowUpOnly((v) => !v)}
            >
              {followUpOnly ? ta('showingFollowUps') : ta('needsFollowUpOnly')}
            </Button>
          ) : null
        }
      >
        {statsError ? (
          <div className="rounded-md border border-[color:var(--warning-soft)] bg-[color:var(--warning-soft)] px-3 py-2 text-sm text-[color:var(--warning-ink)]">
            {statsError}
          </div>
        ) : !stats ? (
          <Skeleton size="block" />
        ) : followUpLeaders.length === 0 ? (
          <EmptyState
            icon="chart"
            tone="sage"
            title={ta('noLeadersFollowUp')}
            description={ta('noLeadersFollowUpBody')}
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{ta('leader')}</TH>
                  <TH>{ta('sessionsAttended')}</TH>
                  <TH>{ta('rate')}</TH>
                  <TH>{ta('band')}</TH>
                  <TH>{ta('suggestedFollowUp')}</TH>
                </TR>
              </THead>
              <TBody>
                {stats.people
                  .filter((p) => !followUpOnly || p.band === 'irregular' || p.band === 'missing')
                  .slice(0, followUpOnly ? 50 : 15)
                  .map((p) => (
                  <TR key={p.personId}>
                    <TD>
                      <Link
                        href={`/admin/people/${p.personId}`}
                        className="font-medium text-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                      >
                        {p.displayName}
                      </Link>
                    </TD>
                    <TD className="tabular-nums">
                      {p.presentCount} / {p.sessionsHeld}
                    </TD>
                    <TD className="tabular-nums">
                      {p.rate === null ? '—' : `${Math.round(p.rate * 100)}%`}
                    </TD>
                    <TD>
                      <StatusPill tone={bandTone(p.band)}>
                        {titleCase(p.band)}
                      </StatusPill>
                    </TD>
                    <TD className="text-sm">
                      {p.suggestedNudge ? (
                        <>
                          <span className="font-medium text-foreground">
                            {ta(`nudge.${p.suggestedNudge}.label`)}
                          </span>
                          <div className="text-xs text-muted-foreground">
                            {ta(`nudge.${p.suggestedNudge}.hint`)}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">{ta('tooEarlyToTell')}</span>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Panel>

      <OpenSessionDialog
        open={openSessionOpen}
        events={[...todayEvents, ...recentEvents]}
        presetEventId={presetEventId}
        onClose={() => {
          setOpenSessionOpen(false);
          setPresetEventId(null);
        }}
        onOpened={(session, event) => {
          setSessionsByEvent((prev) => {
            const existing = prev[session.eventId] ?? [];
            return {
              ...prev,
              [session.eventId]: [
                session,
                ...existing.filter((s) => s.id !== session.id),
              ],
            };
          });
          goCapture(event.id, session.id);
        }}
      />
    </div>
  );
}

interface EventSessionTableProps {
  events: readonly EventRow[];
  sessionsByEvent: Record<string, AttendanceSession[]>;
  reopeningId: string | null;
  showDate?: boolean;
  onOpen: (eventId: string) => void;
  onContinue: (eventId: string, sessionId: string) => void;
  onView: (eventId: string, sessionId: string) => void;
  onReopen: (session: AttendanceSession) => void;
  onCorrections: () => void;
  labels: {
    event: string;
    sessions: string;
    action: string;
    openSession: string;
    continue: string;
    view: string;
    reopen: string;
    corrections: string;
    open: string;
    finalized: string;
    noSessions: string;
    date?: string;
  };
}

function EventSessionTable({
  events,
  sessionsByEvent,
  reopeningId,
  showDate = false,
  onOpen,
  onContinue,
  onView,
  onReopen,
  onCorrections,
  labels,
}: EventSessionTableProps): React.ReactElement {
  return (
    <TableWrap>
      <Table>
        <THead>
          <TR noHover>
            <TH>{labels.event}</TH>
            {showDate && labels.date ? <TH>{labels.date}</TH> : null}
            <TH>{labels.sessions}</TH>
            <TH>{labels.action}</TH>
          </TR>
        </THead>
        <TBody>
          {events.map((ev) => {
            const sessions = sessionsByEvent[ev.id] ?? [];
            const openSession = sessions.find((s) => s.status === 'open');
            const finalized = sessions.filter((s) => s.status === 'finalized');
            const latestFinalized = finalized[0] ?? null;
            return (
              <TR key={ev.id}>
                <TD>
                  <Link
                    href={`/admin/events/${ev.id}`}
                    className="font-medium text-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                  >
                    {ev.title}
                  </Link>
                </TD>
                {showDate ? (
                  <TD className="text-sm text-muted-foreground">
                    {formatDate(ev.serviceDate)}
                  </TD>
                ) : null}
                <TD>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={sessions.length > 0 ? 'sage' : 'neutral'}>
                      {sessions.length}
                    </Badge>
                    {openSession ? (
                      <StatusPill tone="info">{labels.open}</StatusPill>
                    ) : latestFinalized ? (
                      <StatusPill tone="success">{labels.finalized}</StatusPill>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {labels.noSessions}
                      </span>
                    )}
                    {openSession ? (
                      <span className="text-xs text-muted-foreground">
                        {titleCase(openSession.mode.replaceAll('_', ' '))}
                      </span>
                    ) : null}
                  </div>
                </TD>
                <TD>
                  <div className="flex flex-wrap gap-2">
                    {openSession ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => onContinue(ev.id, openSession.id)}
                      >
                        {labels.continue}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onOpen(ev.id)}
                      >
                        {labels.openSession}
                      </Button>
                    )}
                    {latestFinalized ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onView(ev.id, latestFinalized.id)}
                        >
                          {labels.view}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={reopeningId === latestFinalized.id}
                          onClick={() => onReopen(latestFinalized)}
                        >
                          {labels.reopen}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={onCorrections}
                        >
                          {labels.corrections}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </TableWrap>
  );
}

function aggregateTotals(
  map: Record<string, readonly AttendanceSession[]>,
): { total: number } {
  let total = 0;
  for (const sessions of Object.values(map)) {
    for (const s of sessions) {
      if (!s.summary) continue;
      total += s.summary.totalCount;
    }
  }
  return { total };
}

function bandTone(
  band: string,
): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (band) {
    case 'consistent':
    case 'strong':
      return 'success';
    case 'irregular':
      return 'warning';
    case 'missing':
      return 'danger';
    case 'drifting':
      return 'warning';
    case 'missing':
    case 'at_risk':
      return 'danger';
    case 'insufficient_data':
    case 'new':
      return 'info';
    default:
      return 'neutral';
  }
}
