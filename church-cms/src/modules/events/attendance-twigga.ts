import { createHash, randomBytes } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import { listParticipationsForUnitTwigga } from '@/modules/ministries/repository-twigga';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { conflict } from '@/platform/errors';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { isAdult } from '@/modules/people/adulthood';
import { getMembershipForPersonTwigga } from '@/modules/membership/repository-twigga';
import {
  insertPersonTwigga,
  updatePersonRowTwigga,
} from '@/modules/people/repository-twigga';
import { createVisitorMembershipTwigga } from '@/modules/membership/repository-twigga';
import type {
  CreateAbsenceNoticeBody,
  CreateCorrectionRequestBody,
  ListAbsenceNoticesQuery,
  ListCorrectionRequestsQuery,
  RecordAttendanceBody,
  UpsertAttendanceSummaryBody,
} from './schemas';
import { getEventTwigga, toEventDoc } from './events-twigga';

const SESSIONS = 'attendance_sessions';
const DAY_AGGREGATES = 'attendance_day_aggregates';
const PEOPLE = 'people';

export type AttendanceRecordDoc = {
  id: string;
  sessionId: string;
  personId: string;
  presence: string;
  source: string;
  checkedInAt: string;
  checkInName: string | null;
  checkInPhone: string | null;
  ageBand: string | null;
  gender: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type AttendanceSummaryDoc = {
  id: string;
  sessionId: string;
  menCount: number;
  womenCount: number;
  childrenCount: number;
  visitorsCount: number;
  totalCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type AttendanceSessionDoc = {
  id: string;
  churchId: string;
  eventId: string;
  mode: string;
  status: string;
  recordedAt: string;
  finalizedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  records: AttendanceRecordDoc[];
  summary: AttendanceSummaryDoc | null;
};

function sessionsPath(churchId: string): string {
  return churchCollection(churchId, SESSIONS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNumber(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function toRecordDoc(
  raw: Record<string, unknown>,
  sessionId: string,
): AttendanceRecordDoc {
  return {
    id: String(raw.id),
    sessionId: String(raw.sessionId ?? sessionId),
    personId: String(raw.personId),
    presence: String(raw.presence ?? 'present'),
    source: String(raw.source ?? 'manual'),
    checkedInAt: String(raw.checkedInAt ?? raw.createdAt ?? new Date().toISOString()),
    checkInName: asString(raw.checkInName),
    checkInPhone: asString(raw.checkInPhone),
    ageBand: asString(raw.ageBand),
    gender: asString(raw.gender),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
    createdBy: asString(raw.createdBy),
    updatedBy: asString(raw.updatedBy),
    deletedAt: asString(raw.deletedAt),
  };
}

function toSummaryDoc(
  raw: Record<string, unknown>,
  sessionId: string,
): AttendanceSummaryDoc {
  return {
    id: String(raw.id),
    sessionId: String(raw.sessionId ?? sessionId),
    menCount: asNumber(raw.menCount),
    womenCount: asNumber(raw.womenCount),
    childrenCount: asNumber(raw.childrenCount),
    visitorsCount: asNumber(raw.visitorsCount),
    totalCount: asNumber(raw.totalCount),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? new Date().toISOString()),
    createdBy: asString(raw.createdBy),
    updatedBy: asString(raw.updatedBy),
    deletedAt: asString(raw.deletedAt),
  };
}

export function toAttendanceSessionDoc(
  fields: Record<string, unknown>,
): AttendanceSessionDoc {
  const records = Array.isArray(fields.records) ? fields.records : [];
  const summaryRaw =
    fields.summary && typeof fields.summary === 'object'
      ? (fields.summary as Record<string, unknown>)
      : null;
  const id = String(fields.id);
  return {
    id,
    churchId: String(fields.churchId),
    eventId: String(fields.eventId),
    mode: String(fields.mode),
    status: String(fields.status ?? 'open'),
    recordedAt: String(fields.recordedAt ?? fields.createdAt),
    finalizedAt: asString(fields.finalizedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    records: records
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .map((r) => toRecordDoc(r, id)),
    summary:
      summaryRaw && !summaryRaw.deletedAt
        ? toSummaryDoc(summaryRaw, id)
        : null,
  };
}

export function sessionRowFromDoc(doc: AttendanceSessionDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    eventId: doc.eventId,
    mode: doc.mode,
    status: doc.status,
    recordedAt: new Date(doc.recordedAt),
    finalizedAt: doc.finalizedAt ? new Date(doc.finalizedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export function recordRowFromDoc(rec: AttendanceRecordDoc) {
  return {
    id: rec.id,
    sessionId: rec.sessionId,
    personId: rec.personId,
    presence: rec.presence,
    source: rec.source,
    checkedInAt: new Date(rec.checkedInAt),
    checkInName: rec.checkInName,
    checkInPhone: rec.checkInPhone,
    ageBand: rec.ageBand,
    gender: rec.gender,
    createdAt: new Date(rec.createdAt),
    updatedAt: new Date(rec.updatedAt),
    createdBy: rec.createdBy,
    updatedBy: rec.updatedBy,
    deletedAt: rec.deletedAt ? new Date(rec.deletedAt) : null,
  };
}

export function summaryRowFromDoc(sum: AttendanceSummaryDoc) {
  return {
    id: sum.id,
    sessionId: sum.sessionId,
    menCount: sum.menCount,
    womenCount: sum.womenCount,
    childrenCount: sum.childrenCount,
    visitorsCount: sum.visitorsCount,
    totalCount: sum.totalCount,
    createdAt: new Date(sum.createdAt),
    updatedAt: new Date(sum.updatedAt),
    createdBy: sum.createdBy,
    updatedBy: sum.updatedBy,
    deletedAt: sum.deletedAt ? new Date(sum.deletedAt) : null,
  };
}

async function loadSession(ctx: Ctx, sessionId: string) {
  const fields = await twiggaGetDocument(sessionsPath(ctx.churchId), sessionId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toAttendanceSessionDoc({ ...fields, id: sessionId });
}

async function saveSession(doc: AttendanceSessionDoc) {
  await twiggaSetDocument(sessionsPath(doc.churchId), doc.id, { ...doc });
}

export function refuseUnmigratedAttendance(): never {
  throw conflict(
    'This attendance operation is not available on Document DB yet.',
  );
}

export async function insertAttendanceSessionTwigga(
  ctx: Ctx,
  eventId: string,
  mode: string,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: AttendanceSessionDoc = {
    id,
    churchId: ctx.churchId,
    eventId,
    mode,
    status: 'open',
    recordedAt: now,
    finalizedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    records: [],
    summary: null,
  };
  await saveSession(doc);
  return id;
}

export async function getAttendanceSessionByIdTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const doc = await loadSession(ctx, sessionId);
  return doc ? sessionRowFromDoc(doc) : null;
}

export async function insertAttendanceRecordTwigga(
  ctx: Ctx,
  sessionId: string,
  body: RecordAttendanceBody,
): Promise<string> {
  const result = await upsertAttendanceRecordTwigga(ctx, sessionId, body);
  return result.id;
}

export async function upsertAttendanceRecordTwigga(
  ctx: Ctx,
  sessionId: string,
  body: RecordAttendanceBody,
): Promise<{ id: string; created: boolean }> {
  const current = await loadSession(ctx, sessionId);
  if (!current) return { id: newId(), created: false };
  const now = new Date().toISOString();
  const existing = current.records.find(
    (r) => r.personId === body.personId && !r.deletedAt,
  );
  if (existing) {
    existing.presence = body.presence;
    existing.source = body.source;
    existing.checkedInAt = now;
    existing.updatedAt = now;
    existing.updatedBy = ctx.actor.userAccountId;
    existing.deletedAt = null;
    current.updatedAt = now;
    current.updatedBy = ctx.actor.userAccountId;
    await saveSession(current);
    return { id: existing.id, created: false };
  }
  const revived = current.records.find((r) => r.personId === body.personId);
  if (revived) {
    revived.presence = body.presence;
    revived.source = body.source;
    revived.checkedInAt = now;
    revived.updatedAt = now;
    revived.updatedBy = ctx.actor.userAccountId;
    revived.deletedAt = null;
    current.updatedAt = now;
    current.updatedBy = ctx.actor.userAccountId;
    await saveSession(current);
    return { id: revived.id, created: false };
  }
  const id = newId();
  current.records.push({
    id,
    sessionId,
    personId: body.personId,
    presence: body.presence,
    source: body.source,
    checkedInAt: now,
    checkInName: null,
    checkInPhone: null,
    ageBand: null,
    gender: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
  return { id, created: true };
}

export async function reopenAttendanceSessionTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return;
  current.status = 'open';
  current.finalizedAt = null;
  current.updatedAt = new Date().toISOString();
  current.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
}

export async function countAttendanceRecordsTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return 0;
  return current.records.filter((r) => !r.deletedAt).length;
}

export async function upsertAttendanceSummaryTwigga(
  ctx: Ctx,
  sessionId: string,
  body: UpsertAttendanceSummaryBody,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return sessionId;
  const now = new Date().toISOString();
  if (current.summary) {
    current.summary.menCount = body.menCount;
    current.summary.womenCount = body.womenCount;
    current.summary.childrenCount = body.childrenCount;
    current.summary.visitorsCount = body.visitorsCount;
    current.summary.totalCount = body.totalCount;
    current.summary.updatedAt = now;
    current.summary.updatedBy = ctx.actor.userAccountId;
    current.summary.deletedAt = null;
    current.updatedAt = now;
    current.updatedBy = ctx.actor.userAccountId;
    await saveSession(current);
    return current.summary.id;
  }
  const id = newId();
  current.summary = {
    id,
    sessionId,
    menCount: body.menCount,
    womenCount: body.womenCount,
    childrenCount: body.childrenCount,
    visitorsCount: body.visitorsCount,
    totalCount: body.totalCount,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
  return id;
}

export async function getAttendanceSummaryTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current?.summary) return null;
  return summaryRowFromDoc(current.summary);
}

export async function finalizeAttendanceSessionTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return;
  const now = new Date().toISOString();
  current.status = 'finalized';
  current.finalizedAt = now;
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
}

export async function listAttendanceSessionsForEventTwigga(
  ctx: Ctx,
  eventId: string,
) {
  const rows = await twiggaQueryDocuments(sessionsPath(ctx.churchId), {
    filters: [{ fieldPath: 'eventId', op: '==', value: eventId }],
    limit: 200,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toAttendanceSessionDoc({ ...r.fields, id: r.id });
    })
    .filter((d) => !d.deletedAt && d.eventId === eventId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
    .map(sessionRowFromDoc);
}

export async function listAttendanceRecordsTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return [];
  return current.records
    .filter((r) => !r.deletedAt)
    .sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt))
    .map(recordRowFromDoc);
}

export async function enrichRecordDemographyFromPersonTwigga(
  ctx: Ctx,
  sessionId: string,
  personId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, PEOPLE),
    personId,
  );
  if (!fields || fields.deletedAt) return;
  assertTenantDoc(ctx, fields);
  const current = await loadSession(ctx, sessionId);
  if (!current) return;
  const record = current.records.find(
    (r) => r.personId === personId && !r.deletedAt,
  );
  if (!record) return;
  const dob = asString(fields.dateOfBirth);
  const gender = asString(fields.gender);
  let changed = false;
  if (!record.ageBand && dob) {
    record.ageBand = isAdult(dob) ? 'adult' : 'child';
    changed = true;
  }
  if (!record.gender && gender) {
    record.gender = gender;
    changed = true;
  }
  if (!changed) return;
  record.updatedAt = new Date().toISOString();
  record.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
}

export async function recomputeAttendanceSummaryFromRecordsTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return;
  let menCount = 0;
  let womenCount = 0;
  let childrenCount = 0;
  let visitorsCount = 0;
  for (const rec of current.records) {
    if (rec.deletedAt) continue;
    if (rec.presence !== 'present' && rec.presence !== 'late') continue;
    if (rec.ageBand === 'adult' && rec.gender === 'male') menCount += 1;
    if (rec.ageBand === 'adult' && rec.gender === 'female') womenCount += 1;
    if (rec.ageBand === 'child') childrenCount += 1;
    const membership = await getMembershipForPersonTwigga(ctx, rec.personId);
    if (membership?.status === 'visitor') visitorsCount += 1;
  }
  await upsertAttendanceSummaryTwigga(ctx, sessionId, {
    menCount,
    womenCount,
    childrenCount,
    visitorsCount,
    totalCount: menCount + womenCount + childrenCount,
  });
}

export async function upsertDayAggregateForSessionTwigga(
  ctx: Ctx,
  sessionId: string,
) {
  const session = await loadSession(ctx, sessionId);
  if (!session) return;
  const event = await getEventTwigga(ctx, session.eventId);
  if (!event) return;

  const allSessions = await twiggaQueryDocuments(sessionsPath(ctx.churchId), {
    limit: 500,
  });
  const events = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'events'),
    { limit: 500 },
  );
  const eventById = new Map(
    events.map((e) => [String(e.fields.id), e.fields] as const),
  );

  const sessions: Record<
    string,
    {
      men: number;
      women: number;
      children: number;
      visitors: number;
      total: number;
      hasSummary: boolean;
    }
  > = {};
  let men = 0;
  let women = 0;
  let children = 0;
  let visitors = 0;
  let anySummary = false;
  let recordFallbackTotal = 0;

  for (const row of allSessions) {
    if (row.fields.deletedAt) continue;
    const doc = toAttendanceSessionDoc({ ...row.fields, id: row.id });
    const ev = eventById.get(doc.eventId);
    if (!ev || ev.deletedAt) continue;
    if (String(ev.serviceDate) !== event.serviceDate) continue;
    const hasSummary = Boolean(doc.summary);
    const m = doc.summary?.menCount ?? 0;
    const w = doc.summary?.womenCount ?? 0;
    const c = doc.summary?.childrenCount ?? 0;
    const v = doc.summary?.visitorsCount ?? 0;
    const recordTotal = doc.records.filter(
      (r) =>
        !r.deletedAt && (r.presence === 'present' || r.presence === 'late'),
    ).length;
    const bodyTotal = m + w + c;
    const total = hasSummary ? bodyTotal : recordTotal;
    sessions[doc.id] = {
      men: hasSummary ? m : 0,
      women: hasSummary ? w : 0,
      children: hasSummary ? c : 0,
      visitors: hasSummary ? v : 0,
      total,
      hasSummary,
    };
    if (hasSummary) {
      anySummary = true;
      men += m;
      women += w;
      children += c;
      visitors += v;
    }
    recordFallbackTotal += recordTotal;
  }

  const totalCount = anySummary ? men + women + children : recordFallbackTotal;
  const breakdown = {
    men: anySummary ? men : 0,
    women: anySummary ? women : 0,
    children: anySummary ? children : 0,
    visitors: anySummary ? visitors : 0,
    total: totalCount,
    sessions,
  };
  const now = new Date().toISOString();
  const aggId = event.serviceDate;
  const existing = await twiggaGetDocument(
    churchCollection(ctx.churchId, DAY_AGGREGATES),
    aggId,
  );
  await twiggaSetDocument(
    churchCollection(ctx.churchId, DAY_AGGREGATES),
    aggId,
    {
      id: existing?.id ? String(existing.id) : newId(),
      churchId: ctx.churchId,
      serviceDate: event.serviceDate,
      totalCount,
      breakdown,
      createdAt: existing?.createdAt
        ? String(existing.createdAt)
        : now,
      updatedAt: now,
      createdBy: existing?.createdBy
        ? String(existing.createdBy)
        : ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    },
  );
}

export async function upsertAttendancePresenceTwigga(
  ctx: Ctx,
  sessionId: string,
  personId: string,
  presence: string,
) {
  const result = await upsertAttendanceRecordTwigga(ctx, sessionId, {
    personId,
    presence: presence as RecordAttendanceBody['presence'],
    source: 'manual',
  });
  return result.id;
}

export async function findPersonIdByPhoneTwigga(ctx: Ctx, phone: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, PEOPLE),
    { limit: 500 },
  );
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    const contacts = Array.isArray(row.fields.contacts)
      ? row.fields.contacts
      : [];
    for (const c of contacts) {
      if (!c || typeof c !== 'object') continue;
      const contact = c as Record<string, unknown>;
      if (contact.deletedAt) continue;
      if (contact.channel === 'phone' && contact.value === phone) {
        return String(row.fields.id);
      }
    }
  }
  return null;
}

export async function insertGuestPersonTwigga(
  ctx: Ctx,
  displayName: string,
  phone?: string,
  gender?: 'female' | 'male',
) {
  const personId = await insertPersonTwigga(ctx, {
    displayName,
    phoneE164: phone,
  });
  if (gender) {
    const fields = await twiggaGetDocument(
      churchCollection(ctx.churchId, PEOPLE),
      personId,
    );
    if (fields) {
      await twiggaSetDocument(churchCollection(ctx.churchId, PEOPLE), personId, {
        ...fields,
        gender,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  await createVisitorMembershipTwigga(ctx, personId);
  return personId;
}

export async function refreshPersonFromCheckInTwigga(
  ctx: Ctx,
  personId: string,
  opts: { name?: string; gender?: 'female' | 'male' },
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, PEOPLE),
    personId,
  );
  if (!fields || fields.deletedAt) return;
  assertTenantDoc(ctx, fields);
  const displayName = String(fields.displayName ?? '');
  const stub =
    !displayName ||
    /^qr guest$/i.test(displayName.trim()) ||
    displayName.trim().length < 2;
  if (opts.name && stub) {
    await updatePersonRowTwigga(ctx, personId, { displayName: opts.name });
  }
  if (opts.gender && !fields.gender) {
    const latest = await twiggaGetDocument(
      churchCollection(ctx.churchId, PEOPLE),
      personId,
    );
    if (latest) {
      await twiggaSetDocument(churchCollection(ctx.churchId, PEOPLE), personId, {
        ...latest,
        gender: opts.gender,
        updatedAt: new Date().toISOString(),
        updatedBy: ctx.actor.userAccountId,
      });
    }
  }
}

export async function upsertQrAttendanceRecordTwigga(
  ctx: Ctx,
  sessionId: string,
  personId: string,
  opts: {
    checkInName?: string;
    checkInPhone?: string;
    ageBand: 'adult' | 'child';
    gender: 'female' | 'male';
  },
) {
  const current = await loadSession(ctx, sessionId);
  if (!current) return newId();
  const now = new Date().toISOString();
  const existing = current.records.find((r) => r.personId === personId);
  if (existing) {
    existing.presence = 'present';
    existing.source = 'qr';
    existing.checkInName = opts.checkInName ?? null;
    existing.checkInPhone = opts.checkInPhone ?? null;
    existing.ageBand = opts.ageBand;
    existing.gender = opts.gender;
    existing.checkedInAt = now;
    existing.updatedAt = now;
    existing.updatedBy = ctx.actor.userAccountId;
    existing.deletedAt = null;
    await saveSession(current);
    return existing.id;
  }
  const id = newId();
  current.records.push({
    id,
    sessionId,
    personId,
    presence: 'present',
    source: 'qr',
    checkedInAt: now,
    checkInName: opts.checkInName ?? null,
    checkInPhone: opts.checkInPhone ?? null,
    ageBand: opts.ageBand,
    gender: opts.gender,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await saveSession(current);
  return id;
}

const QR_TOKENS = 'attendance_qr_tokens';
const QR_INDEX = 'attendance_qr_index';
const ABSENCE_NOTICES = 'absence_notices';
const CORRECTIONS = 'attendance_corrections';

function hashQrToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function mintQrToken(): string {
  return randomBytes(24).toString('base64url');
}

export async function insertQrTokenTwigga(
  ctx: Ctx,
  sessionId: string,
  expiresAt: Date,
) {
  const token = mintQrToken();
  const id = newId();
  const now = new Date().toISOString();
  const tokenHash = hashQrToken(token);
  await twiggaSetDocument(churchCollection(ctx.churchId, QR_TOKENS), id, {
    id,
    churchId: ctx.churchId,
    sessionId,
    tokenHash,
    expiresAt: expiresAt.toISOString(),
    revokedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  await twiggaSetDocument(QR_INDEX, tokenHash, {
    id: tokenHash,
    churchId: ctx.churchId,
    sessionId,
    tokenHash,
    expiresAt: expiresAt.toISOString(),
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return { id, token, expiresAt };
}

export async function findValidQrTokenTwigga(token: string) {
  const tokenHash = hashQrToken(token);
  const fields = await twiggaGetDocument(QR_INDEX, tokenHash);
  if (!fields || fields.deletedAt) return null;
  const churchId = String(fields.churchId);
  const sessionId = String(fields.sessionId);
  const sessionFields = await twiggaGetDocument(
    churchCollection(churchId, SESSIONS),
    sessionId,
  );
  if (!sessionFields || sessionFields.deletedAt) return null;
  const session = toAttendanceSessionDoc({ ...sessionFields, id: sessionId });
  return {
    id: String(fields.id),
    sessionId,
    expiresAt: new Date(String(fields.expiresAt)),
    revokedAt: fields.revokedAt ? new Date(String(fields.revokedAt)) : null,
    churchId,
    status: session.status,
    mode: session.mode,
  };
}

function absenceNoticeRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    householdId: asString(fields.householdId),
    serviceDate: String(fields.serviceDate),
    eventId: asString(fields.eventId),
    reason: String(fields.reason ?? ''),
    status: String(fields.status ?? 'notified'),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

export async function insertAbsenceNoticeTwigga(
  ctx: Ctx,
  body: CreateAbsenceNoticeBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(churchCollection(ctx.churchId, ABSENCE_NOTICES), id, {
    id,
    churchId: ctx.churchId,
    personId: body.personId,
    householdId: body.householdId ?? null,
    serviceDate: body.serviceDate,
    eventId: body.eventId ?? null,
    reason: body.reason,
    status: 'notified',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function listAbsenceNoticesTwigga(
  ctx: Ctx,
  query: ListAbsenceNoticesQuery,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, ABSENCE_NOTICES),
    { limit: Math.max(query.limit * 3, 200) },
  );
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt);
  if (query.from) docs = docs.filter((f) => String(f.serviceDate) >= query.from!);
  if (query.to) docs = docs.filter((f) => String(f.serviceDate) <= query.to!);
  if (query.status) docs = docs.filter((f) => String(f.status) === query.status);
  docs.sort((a, b) =>
    String(b.serviceDate).localeCompare(String(a.serviceDate)),
  );
  return docs.slice(0, query.limit).map(absenceNoticeRow);
}

export async function getAbsenceNoticeTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, ABSENCE_NOTICES),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return absenceNoticeRow(fields);
}

function correctionRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    personId: String(fields.personId),
    sessionId: String(fields.sessionId),
    requestedPresence: String(fields.requestedPresence ?? 'present'),
    status: String(fields.status ?? 'pending'),
    note: asString(fields.note),
    resolutionNote: asString(fields.resolutionNote),
    resolvedByUserId: asString(fields.resolvedByUserId),
    resolvedAt: fields.resolvedAt ? new Date(String(fields.resolvedAt)) : null,
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
    churchId: String(fields.churchId),
  };
}

export async function insertCorrectionRequestTwigga(
  ctx: Ctx,
  body: CreateCorrectionRequestBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(
    churchCollection(ctx.churchId, CORRECTIONS),
    id,
    {
      id,
      churchId: ctx.churchId,
      personId: body.personId,
      sessionId: body.sessionId,
      requestedPresence: body.requestedPresence,
      note: body.note ?? null,
      status: 'pending',
      resolutionNote: null,
      resolvedByUserId: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    },
  );
  return id;
}

export async function getCorrectionRequestTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, CORRECTIONS),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  const session = await loadSession(ctx, String(fields.sessionId));
  const event = session ? await getEventTwigga(ctx, session.eventId) : null;
  const row = correctionRow(fields);
  return {
    ...row,
    serviceDate: event?.serviceDate ?? null,
    eventTitle: event?.title ?? null,
  };
}

export async function listCorrectionRequestsTwigga(
  ctx: Ctx,
  query: ListCorrectionRequestsQuery,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, CORRECTIONS),
    {
      filters: [{ fieldPath: 'status', op: '==', value: query.status }],
      limit: query.limit,
      orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
    },
  );
  const out: Array<ReturnType<typeof correctionRow> & {
    serviceDate: string | null;
    eventTitle: string | null;
  }> = [];
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    assertTenantDoc(ctx, row.fields);
    const session = await loadSession(ctx, String(row.fields.sessionId));
    const event = session ? await getEventTwigga(ctx, session.eventId) : null;
    const mapped = correctionRow(row.fields);
    out.push({
      ...mapped,
      serviceDate: event?.serviceDate ?? null,
      eventTitle: event?.title ?? null,
    });
  }
  return out;
}

export async function resolveCorrectionRequestRowTwigga(
  ctx: Ctx,
  id: string,
  status: 'approved' | 'rejected',
  resolutionNote?: string,
) {
  const current = await getCorrectionRequestTwigga(ctx, id);
  if (!current) return;
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, CORRECTIONS),
    id,
  );
  if (!fields) return;
  await twiggaSetDocument(
    churchCollection(ctx.churchId, CORRECTIONS),
    id,
    {
      ...fields,
      status,
      resolutionNote: resolutionNote ?? null,
      resolvedByUserId: ctx.actor.userAccountId,
      resolvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: ctx.actor.userAccountId,
    },
  );
}

export async function findOpenCorrectionForPersonSessionTwigga(
  ctx: Ctx,
  personId: string,
  sessionId: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, CORRECTIONS),
    {
      filters: [
        { fieldPath: 'personId', op: '==', value: personId },
        { fieldPath: 'sessionId', op: '==', value: sessionId },
        { fieldPath: 'status', op: '==', value: 'pending' },
      ],
      limit: 5,
    },
  );
  const match = rows.find((r) => !r.fields.deletedAt);
  if (!match) return null;
  return correctionRow(match.fields);
}

async function loadAllSessions(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(sessionsPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toAttendanceSessionDoc({ ...r.fields, id: r.id });
    })
    .filter((d) => !d.deletedAt);
}

async function loadAllEvents(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'events'),
    { limit: 500 },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toEventDoc(r.fields);
    })
    .filter((d) => !d.deletedAt);
}

export async function listFinalizedServiceDatesTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const dates = new Set<string>();
  for (const session of sessions) {
    if (session.status !== 'finalized') continue;
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    dates.add(event.serviceDate);
  }
  return [...dates].sort();
}

export async function listFinalizedSessionsInWindowTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const out: Array<{
    sessionId: string;
    serviceDate: string;
    eventTitle: string;
  }> = [];
  for (const session of sessions) {
    if (session.status !== 'finalized') continue;
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    out.push({
      sessionId: session.id,
      serviceDate: event.serviceDate,
      eventTitle: event.title,
    });
  }
  return out.sort((a, b) => {
    const d = a.serviceDate.localeCompare(b.serviceDate);
    if (d !== 0) return d;
    return a.eventTitle.localeCompare(b.eventTitle);
  });
}

export async function listFinalizedSessionIdsByDateTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const latest = new Map<string, { sessionId: string; finalizedAt: string }>();
  for (const session of sessions) {
    if (session.status !== 'finalized') continue;
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    const prev = latest.get(event.serviceDate);
    if (
      !prev ||
      (session.finalizedAt ?? session.updatedAt) >
        (prev.finalizedAt ?? '')
    ) {
      latest.set(event.serviceDate, {
        sessionId: session.id,
        finalizedAt: session.finalizedAt ?? session.updatedAt,
      });
    }
  }
  return new Map(
    [...latest.entries()].map(([date, v]) => [date, v.sessionId]),
  );
}

export async function listPersonPresenceByDateTwigga(
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const byDate = new Map<string, boolean>();
  for (const session of sessions) {
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    for (const rec of session.records) {
      if (rec.deletedAt || rec.personId !== personId) continue;
      const present = rec.presence === 'present' || rec.presence === 'late';
      const prev = byDate.get(event.serviceDate) ?? false;
      byDate.set(event.serviceDate, prev || present);
    }
  }
  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([serviceDate, present]) => ({ serviceDate, present }));
}

export async function listPersonPresenceBySessionTwigga(
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const out: Array<{
    sessionId: string;
    present: boolean;
    recordedPresence: string | null;
  }> = [];
  for (const session of sessions) {
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    const recs = session.records.filter(
      (r) => !r.deletedAt && r.personId === personId,
    );
    if (recs.length === 0) continue;
    recs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const present = recs.some(
      (r) => r.presence === 'present' || r.presence === 'late',
    );
    out.push({
      sessionId: session.id,
      present,
      recordedPresence: recs[0]?.presence ?? null,
    });
  }
  return out;
}

export async function listPersonAbsenceNoticeDatesTwigga(
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, ABSENCE_NOTICES),
    { limit: 500 },
  );
  const dates = new Set<string>();
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.personId) !== personId) continue;
    const d = String(row.fields.serviceDate);
    if (d < from || d > to) continue;
    dates.add(d);
  }
  return [...dates].sort();
}

async function loadHouseholds(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'households'),
    { limit: 500 },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt);
}

export async function findHouseholdIdForPersonTwigga(
  ctx: Ctx,
  personId: string,
) {
  const households = await loadHouseholds(ctx);
  for (const h of households) {
    const members = Array.isArray(h.members) ? h.members : [];
    for (const m of members) {
      if (!m || typeof m !== 'object') continue;
      const member = m as Record<string, unknown>;
      if (member.deletedAt) continue;
      if (String(member.personId) === personId) return String(h.id);
    }
  }
  return null;
}

export async function isPersonInHouseholdTwigga(
  ctx: Ctx,
  householdId: string,
  personId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'households'),
    householdId,
  );
  if (!fields || fields.deletedAt) return false;
  assertTenantDoc(ctx, fields);
  const members = Array.isArray(fields.members) ? fields.members : [];
  return members.some((m) => {
    if (!m || typeof m !== 'object') return false;
    const member = m as Record<string, unknown>;
    return !member.deletedAt && String(member.personId) === personId;
  });
}

export async function getHouseholdAttendanceBundleTwigga(
  ctx: Ctx,
  householdId: string,
  from: string,
  to: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'households'),
    householdId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  const membersRaw = Array.isArray(fields.members) ? fields.members : [];
  const childrenRaw = Array.isArray(fields.children) ? fields.children : [];
  const members: Array<{ personId: string; displayName: string }> = [];
  for (const m of membersRaw) {
    if (!m || typeof m !== 'object') continue;
    const member = m as Record<string, unknown>;
    if (member.deletedAt) continue;
    const person = await twiggaGetDocument(
      churchCollection(ctx.churchId, PEOPLE),
      String(member.personId),
    );
    members.push({
      personId: String(member.personId),
      displayName: person ? String(person.displayName ?? '') : '',
    });
  }
  members.sort((a, b) => a.displayName.localeCompare(b.displayName));
  const children: Array<{ id: string; name: string; age: number }> = [];
  for (const c of childrenRaw) {
    if (!c || typeof c !== 'object') continue;
    const child = c as Record<string, unknown>;
    if (child.deletedAt) continue;
    children.push({
      id: String(child.id),
      name: String(child.name),
      age: Number(child.age),
    });
  }
  children.sort((a, b) => a.name.localeCompare(b.name));

  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const memberIds = new Set(members.map((m) => m.personId));
  const presence: Array<{
    personId: string;
    serviceDate: string;
    present: boolean;
  }> = [];
  for (const session of sessions) {
    const event = eventById.get(session.eventId);
    if (!event) continue;
    if (event.serviceDate < from || event.serviceDate > to) continue;
    for (const rec of session.records) {
      if (rec.deletedAt || !memberIds.has(rec.personId)) continue;
      presence.push({
        personId: rec.personId,
        serviceDate: event.serviceDate,
        present: rec.presence === 'present' || rec.presence === 'late',
      });
    }
  }
  const notices: Array<{ personId: string; serviceDate: string }> = [];
  const noticeRows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, ABSENCE_NOTICES),
    { limit: 500 },
  );
  for (const row of noticeRows) {
    if (row.fields.deletedAt) continue;
    const d = String(row.fields.serviceDate);
    if (d < from || d > to) continue;
    if (String(row.fields.householdId) === householdId) {
      notices.push({
        personId: String(row.fields.personId),
        serviceDate: d,
      });
      continue;
    }
    if (memberIds.has(String(row.fields.personId))) {
      notices.push({
        personId: String(row.fields.personId),
        serviceDate: d,
      });
    }
  }
  const serviceDates = await listFinalizedServiceDatesTwigga(ctx, from, to);
  return {
    householdId,
    label: String(fields.label ?? ''),
    members,
    children,
    presence,
    notices,
    serviceDates,
  };
}

export async function leadershipAttendanceStatsTwigga(
  ctx: Ctx,
  opts: { from?: string; to?: string; unitId?: string; followUpOnly?: boolean },
) {
  const sessions = await loadAllSessions(ctx);
  const events = await loadAllEvents(ctx);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const finalized = sessions.filter((s) => s.status === 'finalized');
  const inRange = finalized.filter((s) => {
    const event = eventById.get(s.eventId);
    if (!event) return false;
    if (opts.from && event.serviceDate < opts.from) return false;
    if (opts.to && event.serviceDate > opts.to) return false;
    if (opts.unitId && event.organisationalUnitId !== opts.unitId) return false;
    return true;
  });
  const sessionsHeld = inRange.length;
  const people = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, PEOPLE),
    { limit: 500 },
  );
  const memberships = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'memberships'),
    { limit: 500 },
  );
  const activeMembers = new Set(
    memberships
      .filter((m) => !m.fields.deletedAt && String(m.fields.status) === 'active')
      .map((m) => String(m.fields.personId)),
  );
  const population: Array<{ personId: string; displayName: string }> = [];
  if (opts.unitId) {
    const parts = await listParticipationsForUnitTwigga(ctx, opts.unitId);
    for (const part of parts) {
      if (part.status !== 'active') continue;
      const person = people.find((p) => String(p.fields.id) === part.personId);
      if (!person || person.fields.deletedAt) continue;
      population.push({
        personId: part.personId,
        displayName: String(person.fields.displayName ?? ''),
      });
    }
  } else {
    for (const person of people) {
      if (person.fields.deletedAt) continue;
      const personId = String(person.fields.id);
      if (!activeMembers.has(personId)) continue;
      population.push({
        personId,
        displayName: String(person.fields.displayName ?? ''),
      });
    }
  }
  const presentByPerson = new Map<string, number>();
  for (const session of inRange) {
    for (const rec of session.records) {
      if (rec.deletedAt) continue;
      if (rec.presence !== 'present' && rec.presence !== 'late') continue;
      presentByPerson.set(
        rec.personId,
        (presentByPerson.get(rec.personId) ?? 0) + 1,
      );
    }
  }
  const notices = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, ABSENCE_NOTICES),
    { limit: 500 },
  );
  const openNotices = new Map<string, number>();
  for (const row of notices) {
    if (row.fields.deletedAt) continue;
    const status = String(row.fields.status);
    if (status !== 'notified' && status !== 'open' && status !== 'pending') {
      continue;
    }
    const d = String(row.fields.serviceDate);
    if (opts.from && d < opts.from) continue;
    if (opts.to && d > opts.to) continue;
    const personId = String(row.fields.personId);
    openNotices.set(personId, (openNotices.get(personId) ?? 0) + 1);
  }
  const out = population.map((person) => ({
    personId: person.personId,
    displayName: person.displayName,
    presentCount: presentByPerson.get(person.personId) ?? 0,
    sessionsHeld,
    openNotices: openNotices.get(person.personId) ?? 0,
  }));
  out.sort((a, b) => a.displayName.localeCompare(b.displayName));
  if (opts.followUpOnly) {
    return out.filter((r) => {
      const rate = sessionsHeld > 0 ? r.presentCount / sessionsHeld : 0;
      return rate < 0.5 || r.presentCount === 0;
    });
  }
  return out;
}
