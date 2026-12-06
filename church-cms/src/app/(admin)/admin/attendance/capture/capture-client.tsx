'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  buttonClassName,
  Field,
  Input,
  PageHeader,
  SearchField,
  Skeleton,
  StatusPill,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { EventRow, Person } from '../../../_lib/api-types';
import { asList } from '../../../_lib/list';
import { formatDateTime, titleCase } from '../../../_lib/format';
import { extractValidationErrors } from '../../people/form-errors';
import { AttendanceQrPanel } from '../attendance-qr-panel';
import { OpenSessionDialog } from '../open-session-dialog';
import {
  type AttendanceRecord,
  type AttendanceSession,
  type PresenceValue,
  maskPhone,
} from '../attendance-types';

/**
 * Full-page capture workspace for one attendance session.
 *
 * Deep-link: `/admin/attendance/capture?eventId=…&sessionId=…`
 * Opens/continues a session with roster taps (upsert/batch), optional QR, headcount, finalize.
 */
export function CaptureClient(): React.ReactElement {
  const ta = useTranslations('AdminAttendance');
  const tc = useTranslations('Common');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { push: toast } = useToast();

  const eventIdParam = searchParams.get('eventId');
  const sessionIdParam = searchParams.get('sessionId');

  const [event, setEvent] = useState<EventRow | null>(null);
  const [session, setSession] = useState<AttendanceSession | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [nameByPersonId, setNameByPersonId] = useState<Record<string, string>>(
    {},
  );
  const [roster, setRoster] = useState<Person[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [pendingByPerson, setPendingByPerson] = useState<Record<string, boolean>>(
    {},
  );
  const [menCount, setMenCount] = useState('0');
  const [womenCount, setWomenCount] = useState('0');
  const [childrenCount, setChildrenCount] = useState('0');
  const [visitorsCount, setVisitorsCount] = useState('0');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingSummary, setSavingSummary] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [reopening, setReopening] = useState(false);

  const isOpen = session?.status === 'open';
  const isHeadcount = session?.mode === 'headcount';
  const allowsRecords =
    session?.mode === 'roll_call' || session?.mode === 'qr_mixed';
  const allowsQr =
    session?.mode === 'roll_call' || session?.mode === 'qr_mixed';
  const allowsSummary =
    session?.mode === 'headcount' || session?.mode === 'qr_mixed';

  const presenceByPerson = useMemo(() => {
    const map: Record<string, PresenceValue> = {};
    for (const r of records) {
      if (!r.personId) continue;
      if (
        r.presence === 'present' ||
        r.presence === 'late' ||
        r.presence === 'absent'
      ) {
        map[r.personId] = r.presence;
      }
    }
    return map;
  }, [records]);

  const liveCounts = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let guests = 0;
    for (const r of records) {
      if (!r.personId) {
        if (r.presence === 'present' || r.presence === 'late') guests += 1;
        continue;
      }
      if (r.presence === 'present') present += 1;
      else if (r.presence === 'late') late += 1;
      else if (r.presence === 'absent') absent += 1;
    }
    return {
      present,
      late,
      absent,
      guests,
      marked: present + late,
      totalRecords: records.length,
      headcount: session?.summary?.totalCount ?? null,
    };
  }, [records, session?.summary?.totalCount]);

  const applySession = useCallback((next: AttendanceSession): void => {
    setSession(next);
    setMenCount(String(next.summary?.menCount ?? 0));
    setWomenCount(String(next.summary?.womenCount ?? 0));
    setChildrenCount(String(next.summary?.childrenCount ?? 0));
    setVisitorsCount(String(next.summary?.visitorsCount ?? 0));
  }, []);

  const loadRecords = useCallback(
    async (sessionId: string): Promise<void> => {
      const payload = await apiFetch<
        AttendanceRecord[] | { data: AttendanceRecord[] }
      >(`/api/v1/attendance-sessions/${sessionId}/records`);
      const list = asList(payload);
      setRecords(list);

      const ids = [
        ...new Set(
          list
            .map((r) => r.personId)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ];
      if (ids.length === 0) return;
      const settled = await Promise.allSettled(
        ids.map(async (id) => {
          const person = await apiFetch<Person>(`/api/v1/people/${id}`);
          return [id, person.displayName] as const;
        }),
      );
      const next: Record<string, string> = {};
      for (const result of settled) {
        if (result.status === 'fulfilled') {
          const [id, name] = result.value;
          next[id] = name;
        }
      }
      setNameByPersonId((prev) => ({ ...prev, ...next }));
    },
    [],
  );

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      if (!eventIdParam && !sessionIdParam) {
        setError(ta('captureMissingParams'));
        setEvent(null);
        setSession(null);
        return;
      }

      let nextSession: AttendanceSession | null = null;
      let nextEventId = eventIdParam;

      if (sessionIdParam) {
        nextSession = await apiFetch<AttendanceSession>(
          `/api/v1/attendance-sessions/${sessionIdParam}`,
        );
        nextEventId = nextSession.eventId;
      }

      if (!nextEventId) {
        setError(ta('captureMissingParams'));
        return;
      }

      const eventRow = await apiFetch<EventRow>(`/api/v1/events/${nextEventId}`);
      setEvent(eventRow);

      if (!nextSession) {
        const payload = await apiFetch<
          AttendanceSession[] | { data: AttendanceSession[] }
        >(`/api/v1/events/${nextEventId}/attendance-sessions`);
        const sessions = asList(payload);
        nextSession =
          sessions.find((s) => s.status === 'open') ?? sessions[0] ?? null;
      }

      if (!nextSession) {
        setSession(null);
        setOpenDialog(true);
        return;
      }

      applySession(nextSession);
      if (
        nextSession.mode === 'roll_call' ||
        nextSession.mode === 'qr_mixed'
      ) {
        await loadRecords(nextSession.id);
      } else {
        setRecords([]);
      }

      // Keep URL in sync once we know both ids (avoid replace loops).
      if (
        eventIdParam !== nextEventId ||
        sessionIdParam !== nextSession.id
      ) {
        const params = new URLSearchParams({
          eventId: nextEventId,
          sessionId: nextSession.id,
        });
        router.replace(`/admin/attendance/capture?${params.toString()}`);
      }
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
  }, [
    applySession,
    eventIdParam,
    loadRecords,
    router,
    sessionIdParam,
    ta,
  ]);

  useLoadEffect(load);

  // Live refresh while open so QR check-ins update Men/Women/Children/Visitors.
  useEffect(() => {
    if (!session?.id || session.status !== 'open') return;
    if (session.mode !== 'qr_mixed' && session.mode !== 'roll_call') return;

    let cancelled = false;
    const tick = async (): Promise<void> => {
      if (document.visibilityState === 'hidden') return;
      try {
        const next = await apiFetch<AttendanceSession>(
          `/api/v1/attendance-sessions/${session.id}`,
        );
        if (cancelled) return;
        applySession(next);
        if (next.mode === 'roll_call' || next.mode === 'qr_mixed') {
          await loadRecords(next.id);
        }
      } catch {
        // Keep last good snapshot; next tick retries.
      }
    };

    const id = window.setInterval(() => {
      void tick();
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [session?.id, session?.status, session?.mode, applySession, loadRecords]);

  // People search for roster marking.
  useEffect(() => {
    if (!isOpen || !allowsRecords) return;
    const q = query.trim();
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          const qs = new URLSearchParams({ limit: '40' });
          if (q.length >= 1) qs.set('q', q);
          const payload = await apiFetch<Person[] | { data: Person[] }>(
            `/api/v1/people?${qs.toString()}`,
          );
          const list = asList(payload);
          setRoster(list);
          const names: Record<string, string> = {};
          for (const p of list) names[p.id] = p.displayName;
          setNameByPersonId((prev) => ({ ...prev, ...names }));
        } catch {
          setRoster([]);
        }
      })();
    }, q.length === 0 ? 0 : 200);
    return () => window.clearTimeout(handle);
  }, [query, isOpen, allowsRecords]);

  const markPresence = async (
    person: Person,
    presence: PresenceValue,
  ): Promise<void> => {
    if (!session || !isOpen) return;
    if (pendingByPerson[person.id]) return;

    const previous = presenceByPerson[person.id];
    const previousRecord = records.find((r) => r.personId === person.id);

    // Optimistic update
    setPendingByPerson((p) => ({ ...p, [person.id]: true }));
    setNameByPersonId((prev) => ({ ...prev, [person.id]: person.displayName }));
    setRecords((prev) => {
      const others = prev.filter((r) => r.personId !== person.id);
      const optimistic: AttendanceRecord = {
        id: previousRecord?.id ?? `optimistic-${person.id}`,
        personId: person.id,
        presence,
        source: previousRecord?.source ?? 'roll_call',
        checkedInAt: new Date().toISOString(),
        checkInName: null,
        checkInPhone: null,
      };
      return [optimistic, ...others];
    });

    try {
      const updated = await apiFetch<AttendanceSession>(
        `/api/v1/attendance-sessions/${session.id}/records`,
        {
          method: 'PUT',
          json: {
            items: [{ personId: person.id, presence, source: 'roll_call' }],
          },
        },
      );
      applySession(updated);
      await loadRecords(session.id);
    } catch (err) {
      // Rollback
      setRecords((prev) => {
        const without = prev.filter((r) => r.personId !== person.id);
        if (!previousRecord && previous === undefined) return without;
        if (previousRecord) return [previousRecord, ...without];
        return without;
      });
      toast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ta('couldNotRecord'),
      });
    } finally {
      setPendingByPerson((p) => {
        const next = { ...p };
        delete next[person.id];
        return next;
      });
    }
  };

  const handleSaveSummary = async (): Promise<void> => {
    if (!session || !isOpen || savingSummary) return;
    const men = Number(menCount);
    const women = Number(womenCount);
    const children = Number(childrenCount);
    const visitors = Number(visitorsCount);
    const nextErrors: Record<string, string> = {};
    if (!Number.isInteger(men) || men < 0) nextErrors.menCount = ta('wholeNumber');
    if (!Number.isInteger(women) || women < 0) {
      nextErrors.womenCount = ta('wholeNumber');
    }
    if (!Number.isInteger(children) || children < 0) {
      nextErrors.childrenCount = ta('wholeNumber');
    }
    if (!Number.isInteger(visitors) || visitors < 0) {
      nextErrors.visitorsCount = ta('wholeNumber');
    }
    if (
      Number.isInteger(men) &&
      Number.isInteger(women) &&
      Number.isInteger(children) &&
      Number.isInteger(visitors) &&
      visitors > men + women + children
    ) {
      nextErrors.visitorsCount = ta('visitorsExceedBody');
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSavingSummary(true);
    try {
      const updated = await apiFetch<AttendanceSession>(
        `/api/v1/attendance-sessions/${session.id}/summary`,
        {
          method: 'PUT',
          json: {
            menCount: men,
            womenCount: women,
            childrenCount: children,
            visitorsCount: visitors,
          },
        },
      );
      applySession(updated);
      toast({ tone: 'success', message: ta('headcountSaved') });
    } catch (err) {
      if (err instanceof ApiError) {
        const parsed = extractValidationErrors(err);
        if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
        toast({
          tone: 'danger',
          message: parsed.formError ?? err.message,
        });
      } else {
        toast({
          tone: 'danger',
          message:
            err instanceof Error ? err.message : ta('couldNotSaveHeadcount'),
        });
      }
    } finally {
      setSavingSummary(false);
    }
  };

  const handleFinalize = async (): Promise<void> => {
    if (!session || !isOpen || finalizing) return;
    if (!confirmFinalize) {
      setConfirmFinalize(true);
      return;
    }
    setFinalizing(true);
    try {
      const updated = await apiFetch<AttendanceSession>(
        `/api/v1/attendance-sessions/${session.id}/finalize`,
        { method: 'POST' },
      );
      applySession(updated);
      setConfirmFinalize(false);
      toast({ tone: 'success', message: ta('sessionFinalized') });
    } catch (err) {
      setConfirmFinalize(false);
      toast({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ta('couldNotFinalize'),
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleReopen = async (): Promise<void> => {
    if (!session || session.status !== 'finalized' || reopening) return;
    setReopening(true);
    try {
      const updated = await apiFetch<AttendanceSession>(
        `/api/v1/attendance-sessions/${session.id}/reopen`,
        { method: 'POST' },
      );
      applySession(updated);
      if (updated.mode === 'roll_call' || updated.mode === 'qr_mixed') {
        await loadRecords(updated.id);
      }
      toast({ tone: 'success', message: ta('sessionReopened') });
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
      setReopening(false);
    }
  };

  const guestRecords = records.filter((r) => !r.personId);
  const busy = savingSummary || finalizing || reopening;

  if (loading && !session && !event) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton size="heading" className="w-64" />
        <Skeleton size="block" />
        <Skeleton size="block" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-28">
      <PageHeader
        eyebrow={
          <Link
            href="/admin/attendance"
            className="inline-flex items-center gap-1 text-foreground hover:text-[color:var(--brand-gold-ink)]"
          >
            <Icon name="arrow-left" size={14} />
            {ta('backToHub')}
          </Link>
        }
        title={event?.title ?? ta('sessionTitle')}
        lede={
          session
            ? `${titleCase(session.mode.replaceAll('_', ' '))} · ${
                isOpen ? ta('open') : ta('finalized')
              }`
            : ta('capturePickMode')
        }
        actions={
          <>
            {session && !isOpen ? (
              <Button
                variant="secondary"
                loading={reopening}
                iconLeft="refresh"
                onClick={() => {
                  void handleReopen();
                }}
              >
                {ta('reopenSession')}
              </Button>
            ) : null}
            {event ? (
              <Link
                href={`/admin/events/${event.id}`}
                className={buttonClassName({ variant: 'ghost' })}
              >
                {ta('viewEvent')}
              </Link>
            ) : null}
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

      {confirmFinalize ? (
        <div
          role="status"
          className="rounded-md border border-[color:var(--warning-soft)] bg-[color:var(--warning-soft)] px-3 py-2 text-sm text-[color:var(--warning-ink)]"
        >
          {ta('finalizeLocksHint')}
        </div>
      ) : null}

      {session ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusPill tone={isOpen ? 'info' : 'success'}>
              {isOpen ? ta('open') : ta('finalized')}
            </StatusPill>
            <Badge tone="neutral">
              {titleCase(session.mode.replaceAll('_', ' '))}
            </Badge>
            <span className="text-muted-foreground">
              {liveCounts.marked} {ta('markedPresent')}
              {liveCounts.guests > 0
                ? ` · ${liveCounts.guests} ${ta('guests')}`
                : ''}
              {liveCounts.headcount != null
                ? ` · ${ta('headcountCount', { count: liveCounts.headcount })}`
                : ''}
            </span>
            {isOpen && allowsQr ? (
              <span className="text-[11px] text-muted-foreground">
                {ta('liveQrRefreshing')}
              </span>
            ) : null}
          </div>
          {session.summary ? (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
                <p className="text-[11px] text-muted-foreground">{ta('men')}</p>
                <p className="text-base font-semibold tabular-nums">
                  {session.summary.menCount}
                </p>
              </li>
              <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
                <p className="text-[11px] text-muted-foreground">{ta('women')}</p>
                <p className="text-base font-semibold tabular-nums">
                  {session.summary.womenCount}
                </p>
              </li>
              <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
                <p className="text-[11px] text-muted-foreground">
                  {ta('children')}
                </p>
                <p className="text-base font-semibold tabular-nums">
                  {session.summary.childrenCount}
                </p>
              </li>
              <li className="rounded-md bg-surface-muted/70 px-2.5 py-2">
                <p className="text-[11px] text-muted-foreground">
                  {ta('visitorsOfWhich')}
                </p>
                <p className="text-base font-semibold tabular-nums">
                  {session.summary.visitorsCount}
                </p>
              </li>
            </ul>
          ) : null}
        </div>
      ) : null}

      {session ? (
        <div
          className={`grid gap-6 ${
            allowsQr ? 'lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]' : ''
          }`}
        >
          <div className="flex min-w-0 flex-col gap-6">
            {allowsRecords ? (
              <section
                className="flex flex-col gap-3"
                aria-labelledby="capture-roster"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="capture-roster"
                      className="text-sm font-medium text-foreground"
                    >
                      {ta('roster')}
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isOpen ? ta('rosterHint') : ta('rosterReadOnly')}
                    </p>
                  </div>
                  {isOpen ? (
                    <div className="w-full max-w-sm">
                      <SearchField
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onClear={() => setQuery('')}
                        placeholder={tc('searchByName')}
                        dense
                      />
                    </div>
                  ) : null}
                </div>

                {isOpen ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
                    {roster.length === 0 ? (
                      <li className="px-3 py-4 text-sm text-muted-foreground">
                        {query.trim()
                          ? ta('noPeopleMatch')
                          : ta('typeToSearchRoster')}
                      </li>
                    ) : (
                      roster.map((person) => {
                        const presence = presenceByPerson[person.id];
                        const pending = Boolean(pendingByPerson[person.id]);
                        return (
                          <li
                            key={person.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {person.displayName}
                              </p>
                              {presence ? (
                                <p className="text-xs text-muted-foreground">
                                  {titleCase(presence)}
                                </p>
                              ) : (
                                <p className="text-xs text-muted-foreground">
                                  {ta('notMarked')}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  ['present', ta('present')],
                                  ['late', ta('late')],
                                  ['absent', ta('absent')],
                                ] as const
                              ).map(([value, label]) => {
                                const active = presence === value;
                                return (
                                  <Button
                                    key={value}
                                    size="sm"
                                    variant={active ? 'primary' : 'secondary'}
                                    disabled={pending || busy}
                                    onClick={() => {
                                      void markPresence(person, value);
                                    }}
                                  >
                                    {label}
                                  </Button>
                                );
                              })}
                            </div>
                          </li>
                        );
                      })
                    )}
                  </ul>
                ) : null}

                {guestRecords.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-medium text-foreground">
                      {ta('guestCheckIns')}
                    </h3>
                    <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
                      {guestRecords.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-foreground">
                              {r.checkInName ?? ta('guest')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateTime(r.checkedInAt)}
                              {maskPhone(r.checkInPhone)
                                ? ` · ${maskPhone(r.checkInPhone)}`
                                : ''}
                              {' · '}
                              {titleCase(r.presence)}
                            </p>
                          </div>
                          <Badge tone="peach">{ta('guest')}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {!isOpen && records.length > 0 ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
                    {records.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium text-foreground">
                            {r.personId
                              ? (nameByPersonId[r.personId] ??
                                r.checkInName ??
                                ta('person'))
                              : (r.checkInName ?? ta('guest'))}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDateTime(r.checkedInAt)} ·{' '}
                            {titleCase(r.presence)}
                          </p>
                        </div>
                        <Badge tone="sage">
                          {titleCase(r.source.replaceAll('_', ' '))}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            {allowsSummary ? (
              <section
                className="flex flex-col gap-3"
                aria-labelledby="capture-headcount"
              >
                <h2
                  id="capture-headcount"
                  className="text-sm font-medium text-foreground"
                >
                  {isHeadcount ? ta('headcount') : ta('optionalHeadcount')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {ta('visitorsOverlayHint')}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={ta('men')} error={fieldErrors.menCount}>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={menCount}
                      disabled={!isOpen || savingSummary}
                      onChange={(e) => setMenCount(e.target.value)}
                    />
                  </Field>
                  <Field label={ta('women')} error={fieldErrors.womenCount}>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={womenCount}
                      disabled={!isOpen || savingSummary}
                      onChange={(e) => setWomenCount(e.target.value)}
                    />
                  </Field>
                  <Field label={ta('children')} error={fieldErrors.childrenCount}>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={childrenCount}
                      disabled={!isOpen || savingSummary}
                      onChange={(e) => setChildrenCount(e.target.value)}
                    />
                  </Field>
                  <Field
                    label={ta('visitorsOfWhich')}
                    error={fieldErrors.visitorsCount}
                  >
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={visitorsCount}
                      disabled={!isOpen || savingSummary}
                      onChange={(e) => setVisitorsCount(e.target.value)}
                    />
                  </Field>
                </div>
                {isOpen ? (
                  <div>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={savingSummary}
                      onClick={() => {
                        void handleSaveSummary();
                      }}
                    >
                      {savingSummary ? ta('saving') : ta('saveHeadcount')}
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>

          {allowsQr ? (
            <aside className="lg:sticky lg:top-4 lg:self-start">
              <div className="rounded-md border border-border bg-surface p-4">
                <AttendanceQrPanel
                  sessionId={session.id}
                  canIssue={Boolean(isOpen)}
                  eventTitle={event?.title}
                />
              </div>
            </aside>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{ta('capturePickMode')}</p>
      )}

      {session && isOpen ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground tabular-nums">
                {liveCounts.marked}
              </span>{' '}
              {ta('markedPresent')}
              {liveCounts.late > 0 ? (
                <>
                  {' · '}
                  <span className="tabular-nums">{liveCounts.late}</span>{' '}
                  {ta('late')}
                </>
              ) : null}
              {liveCounts.guests > 0 ? (
                <>
                  {' · '}
                  <span className="tabular-nums">{liveCounts.guests}</span>{' '}
                  {ta('guests')}
                </>
              ) : null}
              {session.summary ? (
                <>
                  {' · '}
                  {ta('headcountCount', { count: session.summary.totalCount })}
                </>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {confirmFinalize ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setConfirmFinalize(false)}
                    disabled={finalizing}
                  >
                    {ta('notYet')}
                  </Button>
                  <Button
                    variant="primary"
                    loading={finalizing}
                    onClick={() => {
                      void handleFinalize();
                    }}
                  >
                    {finalizing ? ta('finalizing') : ta('yesFinalize')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  iconLeft="check-circle"
                  disabled={busy}
                  onClick={() => {
                    void handleFinalize();
                  }}
                >
                  {ta('finalizeSession')}
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <OpenSessionDialog
        open={openDialog}
        events={event ? [event] : []}
        presetEventId={event?.id ?? eventIdParam}
        onClose={() => {
          setOpenDialog(false);
          if (!session) router.push('/admin/attendance');
        }}
        onOpened={(opened, ev) => {
          applySession(opened);
          setEvent(ev);
          setOpenDialog(false);
          const params = new URLSearchParams({
            eventId: ev.id,
            sessionId: opened.id,
          });
          router.replace(`/admin/attendance/capture?${params.toString()}`);
          if (opened.mode === 'roll_call' || opened.mode === 'qr_mixed') {
            void loadRecords(opened.id);
          }
        }}
      />
    </div>
  );
}
