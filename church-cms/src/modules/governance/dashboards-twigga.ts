import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import { ATTENDANCE_BAND_THRESHOLDS, type AttendanceBand } from './constants';

async function docs(ctx: Ctx, collection: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return { ...r.fields, id: r.fields.id ?? r.id } as Record<string, unknown>;
    })
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

function bandForRate(presentCount: number, sessionsHeld: number): AttendanceBand {
  if (sessionsHeld <= 0) return 'insufficient_data';
  const rate = presentCount / sessionsHeld;
  if (rate >= ATTENDANCE_BAND_THRESHOLDS.consistentMinRate) return 'consistent';
  if (rate >= ATTENDANCE_BAND_THRESHOLDS.irregularMinRate) return 'irregular';
  return 'missing';
}

export async function countMembershipsByStatusTwigga(ctx: Ctx) {
  const rows = await docs(ctx, 'memberships');
  const out: Record<string, number> = {};
  for (const row of rows) {
    const status = String(row.status);
    out[status] = (out[status] ?? 0) + 1;
  }
  return out;
}

export async function countPendingTwigga(ctx: Ctx) {
  const [approvals, joins, apps, anns] = await Promise.all([
    docs(ctx, 'approval_requests'),
    docs(ctx, 'participation_requests'),
    docs(ctx, 'membership_applications'),
    docs(ctx, 'announcements'),
  ]);
  return {
    approvalRequests: approvals.filter((r) => r.status === 'pending').length,
    participationRequests: joins.filter((r) => r.status === 'pending').length,
    membershipApplications: apps.filter((r) => r.status === 'pending').length,
    announcementsPending: anns.filter((r) => r.status === 'pending_approval').length,
  };
}

export async function attendanceOverviewTwigga(
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const [aggregates, sessions, events] = await Promise.all([
    docs(ctx, 'attendance_day_aggregates'),
    docs(ctx, 'attendance_sessions'),
    docs(ctx, 'events'),
  ]);
  const eventById = new Map(events.map((e) => [String(e.id), e]));
  const days = aggregates
    .filter((d) => {
      const day = String(d.serviceDate);
      if (from && day < from) return false;
      if (to && day > to) return false;
      return true;
    })
    .sort((a, b) => String(b.serviceDate).localeCompare(String(a.serviceDate)))
    .slice(0, 90)
    .map((d) => ({
      serviceDate: String(d.serviceDate),
      totalCount: Number(d.totalCount ?? 0),
      breakdown: d.breakdown ?? null,
    }));

  const sessionRows = sessions
    .map((s) => {
      const event = eventById.get(String(s.eventId));
      if (!event) return null;
      const day = String(event.serviceDate);
      if (from && day < from) return null;
      if (to && day > to) return null;
      const summary =
        s.summary && typeof s.summary === 'object'
          ? (s.summary as Record<string, unknown>)
          : null;
      return {
        serviceDate: day,
        title: String(event.title ?? ''),
        mode: String(s.mode ?? ''),
        status: String(s.status ?? ''),
        totalCount: Number(summary?.totalCount ?? 0),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))
    .slice(0, 100);

  return { days, sessions: sessionRows };
}

export async function participationHealthTwigga(ctx: Ctx) {
  const [requests, participations, units] = await Promise.all([
    docs(ctx, 'participation_requests'),
    docs(ctx, 'participations'),
    docs(ctx, 'organisational_units'),
  ]);
  const pending = new Map<string, number>();
  for (const request of requests) {
    if (request.status !== 'pending') continue;
    const unitId = String(request.organisationalUnitId);
    pending.set(unitId, (pending.get(unitId) ?? 0) + 1);
  }
  return {
    activeParticipations: participations.filter((p) => p.status === 'active').length,
    pendingJoinsByUnit: [...pending.entries()].map(([organisationalUnitId, count]) => ({
      organisationalUnitId,
      count,
    })),
    units: units
      .filter((u) => u.status === 'active')
      .map((u) => ({
        id: String(u.id),
        kind: String(u.kind ?? ''),
        name: String(u.name ?? ''),
      })),
  };
}

export async function communicationsSnapshotTwigga(ctx: Ctx) {
  const [anns, jobs] = await Promise.all([
    docs(ctx, 'announcements'),
    docs(ctx, 'message_jobs'),
  ]);
  const byStatus = new Map<string, number>();
  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let pending = 0;
  for (const job of jobs) {
    const status = String(job.status);
    byStatus.set(status, (byStatus.get(status) ?? 0) + 1);
    const deliveries = Array.isArray(job.deliveries) ? job.deliveries : [];
    for (const delivery of deliveries) {
      if (!delivery || typeof delivery !== 'object') continue;
      const row = delivery as Record<string, unknown>;
      if (row.deletedAt) continue;
      if (row.status === 'sent') sent += 1;
      else if (row.status === 'delivered') delivered += 1;
      else if (row.status === 'failed') failed += 1;
      else if (row.status === 'pending') pending += 1;
    }
  }
  return {
    announcementsPending: anns.filter((a) => a.status === 'pending_approval').length,
    messageJobsByStatus: [...byStatus.entries()].map(([status, count]) => ({
      status,
      count,
    })),
    deliveries: { sent, delivered, failed, pending },
  };
}

export async function attendanceFollowUpTwigga(
  ctx: Ctx,
  opts: { from?: string; to?: string; unitId?: string; followUpOnly?: boolean },
) {
  const [sessions, events, people, memberships, participations, notices] =
    await Promise.all([
      docs(ctx, 'attendance_sessions'),
      docs(ctx, 'events'),
      docs(ctx, 'people'),
      docs(ctx, 'memberships'),
      docs(ctx, 'participations'),
      docs(ctx, 'absence_notices'),
    ]);
  const eventById = new Map(events.map((e) => [String(e.id), e]));
  const held = sessions.filter((s) => {
    if (s.status !== 'finalized') return false;
    const event = eventById.get(String(s.eventId));
    if (!event) return false;
    const day = String(event.serviceDate);
    if (opts.from && day < opts.from) return false;
    if (opts.to && day > opts.to) return false;
    if (opts.unitId && String(event.organisationalUnitId) !== opts.unitId) {
      return false;
    }
    return true;
  });
  const sessionsHeld = held.length;
  const present = new Map<string, number>();
  for (const session of held) {
    const records = Array.isArray(session.records) ? session.records : [];
    for (const record of records) {
      if (!record || typeof record !== 'object') continue;
      const row = record as Record<string, unknown>;
      if (row.deletedAt) continue;
      if (row.presence !== 'present' && row.presence !== 'late') continue;
      const personId = String(row.personId);
      present.set(personId, (present.get(personId) ?? 0) + 1);
    }
  }
  const openNotices = new Map<string, number>();
  for (const notice of notices) {
    if (!['notified', 'open', 'pending'].includes(String(notice.status))) continue;
    const day = String(notice.serviceDate ?? '');
    if (opts.from && day < opts.from) continue;
    if (opts.to && day > opts.to) continue;
    const personId = String(notice.personId);
    openNotices.set(personId, (openNotices.get(personId) ?? 0) + 1);
  }
  const personById = new Map(people.map((p) => [String(p.id), p]));
  const populationIds = opts.unitId
    ? participations
        .filter(
          (p) =>
            p.status === 'active' &&
            String(p.organisationalUnitId) === opts.unitId,
        )
        .map((p) => String(p.personId))
    : memberships
        .filter((m) => m.status === 'active')
        .map((m) => String(m.personId));

  const peopleRows = [...new Set(populationIds)]
    .map((personId) => {
      const person = personById.get(personId);
      const presentCount = present.get(personId) ?? 0;
      return {
        personId,
        displayName: person ? String(person.displayName ?? '') : '',
        presentCount,
        sessionsHeld,
        rate: sessionsHeld > 0 ? Number((presentCount / sessionsHeld).toFixed(3)) : null,
        band: bandForRate(presentCount, sessionsHeld),
        openNotices: openNotices.get(personId) ?? 0,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  const filtered = opts.followUpOnly
    ? peopleRows.filter((p) => p.band === 'irregular' || p.band === 'missing')
    : peopleRows;

  return {
    thresholds: ATTENDANCE_BAND_THRESHOLDS,
    sessionsHeld,
    byBand: {
      consistent: peopleRows.filter((p) => p.band === 'consistent').length,
      irregular: peopleRows.filter((p) => p.band === 'irregular').length,
      missing: peopleRows.filter((p) => p.band === 'missing').length,
      insufficient_data: peopleRows.filter((p) => p.band === 'insufficient_data').length,
    },
    people: filtered,
  };
}

export async function unitRosterTwigga(ctx: Ctx, unitId: string) {
  const [participations, appointments, people] = await Promise.all([
    docs(ctx, 'participations'),
    docs(ctx, 'appointments'),
    docs(ctx, 'people'),
  ]);
  const personById = new Map(people.map((p) => [String(p.id), p]));
  const members = participations
    .filter(
      (p) =>
        p.status === 'active' && String(p.organisationalUnitId) === unitId,
    )
    .map((p) => ({
      participationId: String(p.id),
      personId: String(p.personId),
      displayName: String(personById.get(String(p.personId))?.displayName ?? ''),
      roleInUnit: p.roleInUnit ?? null,
      effectiveFrom: p.effectiveFrom ?? null,
      status: String(p.status),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  const leaders = appointments
    .filter(
      (a) =>
        a.status === 'active' && String(a.organisationalUnitId) === unitId,
    )
    .map((a) => ({
      appointmentId: String(a.id),
      personId: String(a.personId),
      displayName: String(personById.get(String(a.personId))?.displayName ?? ''),
      positionId: String(a.positionId),
      effectiveFrom: a.effectiveFrom ?? null,
      status: String(a.status),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  return { members, leaders };
}

export async function unitAttendanceSessionsTwigga(
  ctx: Ctx,
  unitId: string,
  from?: string,
  to?: string,
) {
  const [events, sessions] = await Promise.all([
    docs(ctx, 'events'),
    docs(ctx, 'attendance_sessions'),
  ]);
  const sessionsByEvent = new Map<string, Record<string, unknown>[]>();
  for (const session of sessions) {
    const eventId = String(session.eventId);
    const list = sessionsByEvent.get(eventId) ?? [];
    list.push(session);
    sessionsByEvent.set(eventId, list);
  }
  const rows = [];
  for (const event of events) {
    if (String(event.organisationalUnitId) !== unitId) continue;
    const day = String(event.serviceDate);
    if (from && day < from) continue;
    if (to && day > to) continue;
    for (const session of sessionsByEvent.get(String(event.id)) ?? []) {
      const summary =
        session.summary && typeof session.summary === 'object'
          ? (session.summary as Record<string, unknown>)
          : null;
      const records = Array.isArray(session.records) ? session.records : [];
      const counted = records.filter((record) => {
        if (!record || typeof record !== 'object') return false;
        const row = record as Record<string, unknown>;
        return !row.deletedAt && (row.presence === 'present' || row.presence === 'late');
      }).length;
      rows.push({
        eventId: String(event.id),
        title: String(event.title ?? ''),
        serviceDate: day,
        sessionId: String(session.id),
        mode: String(session.mode ?? ''),
        status: String(session.status ?? ''),
        totalCount: summary?.totalCount != null ? Number(summary.totalCount) : counted,
      });
    }
  }
  rows.sort((a, b) => b.serviceDate.localeCompare(a.serviceDate));
  return { sessions: rows.slice(0, 100) };
}
