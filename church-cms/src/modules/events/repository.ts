import { createHash, randomBytes } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as eventsTwigga from './events-twigga';
import * as attendanceTwigga from './attendance-twigga';
import type {
  CreateAbsenceNoticeBody,
  CreateCorrectionRequestBody,
  CreateEventBody,
  CreateEventTypeBody,
  ListAbsenceNoticesQuery,
  ListCorrectionRequestsQuery,
  ListEventsQuery,
  RecordAttendanceBody,
  UpsertAttendanceSummaryBody,
} from './schemas';

export function hashQrToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function mintQrToken(): string {
  return randomBytes(24).toString('base64url');
}

export async function insertEventType(db: Db, ctx: Ctx, body: CreateEventTypeBody) {
  
    return eventsTwigga.insertEventTypeTwigga(ctx, body);
}

export async function getEventTypeById(db: Db, ctx: Ctx, eventTypeId: string) {
  
    const doc = await eventsTwigga.getEventTypeTwigga(ctx, eventTypeId);
    return doc ? eventsTwigga.eventTypeRowFromDoc(doc) : null;
}

export async function listEventTypes(db: Db, ctx: Ctx) {
  
    return eventsTwigga.listEventTypesTwigga(ctx);
}

export async function getEventTypeByCode(db: Db, ctx: Ctx, code: string) {
  
    const doc = await eventsTwigga.getEventTypeByCodeTwigga(ctx, code);
    return doc ? eventsTwigga.eventTypeRowFromDoc(doc) : null;
}

export async function insertEvent(db: Db, ctx: Ctx, body: CreateEventBody) {
  
    return eventsTwigga.insertEventTwigga(ctx, body);
}

export async function updateEvent(
  db: Db,
  ctx: Ctx,
  eventId: string,
  patch: {
    title?: string;
    description?: string | null;
    location?: string | null;
    serviceDate?: string;
    eventTypeId?: string | null;
    organisationalUnitId?: string | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    status?: string;
    posterMediaId?: string | null;
  },
) {
  
    await eventsTwigga.updateEventTwigga(ctx, eventId, patch);
    return;
}

export async function getEventById(db: Db, ctx: Ctx, eventId: string) {
  
    const doc = await eventsTwigga.getEventTwigga(ctx, eventId);
    return doc ? eventsTwigga.eventRowFromDoc(doc) : null;
}

export async function getRegistrationForPerson(
  db: Db,
  eventId: string,
  personId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return null;
    return eventsTwigga.getRegistrationForPersonTwigga(ctx, eventId, personId);
}

export async function listRegistrationsForEvent(
  db: Db,
  eventId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    return eventsTwigga.listRegistrationsForEventTwigga(ctx, eventId);
}

export async function insertRegistration(
  db: Db,
  ctx: Ctx,
  eventId: string,
  personId: string,
) {
  
    return eventsTwigga.insertRegistrationTwigga(ctx, eventId, personId);
}

export async function setRegistrationStatus(
  db: Db,
  ctx: Ctx,
  registrationId: string,
  status: string,
  eventId?: string,
) {
  
    if (!eventId) {
      throw new Error('eventId is required when DB_PROVIDER=twigga');
    }
    await eventsTwigga.setRegistrationStatusTwigga(
      ctx,
      eventId,
      registrationId,
      status,
    );
    return;
}

export async function listEvents(db: Db, ctx: Ctx, query: ListEventsQuery) {
  
    return eventsTwigga.listEventsTwigga(ctx, query);
}

export async function insertAttendanceSession(
  db: Db,
  ctx: Ctx,
  eventId: string,
  mode: string,
) {
  
    return attendanceTwigga.insertAttendanceSessionTwigga(ctx, eventId, mode);
}

export async function getAttendanceSessionById(db: Db, ctx: Ctx, sessionId: string) {
  
    return attendanceTwigga.getAttendanceSessionByIdTwigga(ctx, sessionId);
}

export async function insertAttendanceRecord(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  body: RecordAttendanceBody,
) {
  
    return attendanceTwigga.insertAttendanceRecordTwigga(ctx, sessionId, body);
}

/** Staff roll-call / manual: insert or update presence on (session_id, person_id). */
export async function upsertAttendanceRecord(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  body: RecordAttendanceBody,
): Promise<{ id: string; created: boolean }> {
  
    return attendanceTwigga.upsertAttendanceRecordTwigga(ctx, sessionId, body);
}

export async function reopenAttendanceSession(db: Db, ctx: Ctx, sessionId: string) {
  
    await attendanceTwigga.reopenAttendanceSessionTwigga(ctx, sessionId);
    return;
}

export async function countAttendanceRecords(
  db: Db,
  sessionId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return 0;
    return attendanceTwigga.countAttendanceRecordsTwigga(ctx, sessionId);
}

export async function upsertAttendanceSummary(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  body: UpsertAttendanceSummaryBody,
) {
  
    return attendanceTwigga.upsertAttendanceSummaryTwigga(ctx, sessionId, body);
}

export async function getAttendanceSummary(
  db: Db,
  sessionId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return null;
    return attendanceTwigga.getAttendanceSummaryTwigga(ctx, sessionId);
}

export async function finalizeAttendanceSession(db: Db, ctx: Ctx, sessionId: string) {
  
    await attendanceTwigga.finalizeAttendanceSessionTwigga(ctx, sessionId);
    return;
}

export async function listAttendanceSessionsForEvent(
  db: Db,
  ctx: Ctx,
  eventId: string,
) {
  
    return attendanceTwigga.listAttendanceSessionsForEventTwigga(ctx, eventId);
}

export async function listAttendanceRecords(
  db: Db,
  sessionId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    return attendanceTwigga.listAttendanceRecordsTwigga(ctx, sessionId);
}

export async function upsertDayAggregateForSession(
  db: Db,
  ctx: Ctx,
  sessionId: string,
) {
  
    await attendanceTwigga.upsertDayAggregateForSessionTwigga(ctx, sessionId);
    return;
}

export async function insertQrToken(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  expiresAt: Date,
) {
  
    return attendanceTwigga.insertQrTokenTwigga(ctx, sessionId, expiresAt);
}

export async function findValidQrToken(db: Db, token: string) {
  
    return attendanceTwigga.findValidQrTokenTwigga(token);
}

export async function insertAbsenceNotice(
  db: Db,
  ctx: Ctx,
  body: CreateAbsenceNoticeBody,
) {
  
    return attendanceTwigga.insertAbsenceNoticeTwigga(ctx, body);
}

export async function listAbsenceNotices(
  db: Db,
  ctx: Ctx,
  query: ListAbsenceNoticesQuery,
) {
  
    return attendanceTwigga.listAbsenceNoticesTwigga(ctx, query);
}

export async function getAbsenceNotice(db: Db, ctx: Ctx, id: string) {
  
    return attendanceTwigga.getAbsenceNoticeTwigga(ctx, id);
}

export async function findPersonIdByPhone(db: Db, phone: string, ctx?: Ctx) {
  
    if (!ctx) return null;
    return attendanceTwigga.findPersonIdByPhoneTwigga(ctx, phone);
}

export async function insertGuestPerson(
  db: Db,
  ctx: Ctx,
  displayName: string,
  phone?: string,
  gender?: 'female' | 'male',
) {
  
    return attendanceTwigga.insertGuestPersonTwigga(
      ctx,
      displayName,
      phone,
      gender,
    );
}

/** Refresh display name / gender on phone-matched people when check-in provides them. */
export async function refreshPersonFromCheckIn(
  db: Db,
  ctx: Ctx,
  personId: string,
  opts: { name?: string; gender?: 'female' | 'male' },
) {
  
    await attendanceTwigga.refreshPersonFromCheckInTwigga(ctx, personId, opts);
    return;
}

export async function upsertQrAttendanceRecord(
  db: Db,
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
  
    return attendanceTwigga.upsertQrAttendanceRecordTwigga(
      ctx,
      sessionId,
      personId,
      opts,
    );
}

/** Fill age_band/gender on a record from Person DOB/gender when missing. */
export async function enrichRecordDemographyFromPerson(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  personId: string,
) {
  
    await attendanceTwigga.enrichRecordDemographyFromPersonTwigga(
      ctx,
      sessionId,
      personId,
    );
    return;
}

/**
 * Derive Men/Women/Children/Visitors from named present|late records.
 * Visitors are an overlay (membership status=visitor), not added into total.
 */
export async function recomputeAttendanceSummaryFromRecords(
  db: Db,
  ctx: Ctx,
  sessionId: string,
) {
  
    await attendanceTwigga.recomputeAttendanceSummaryFromRecordsTwigga(
      ctx,
      sessionId,
    );
    return;
}

export async function upsertAttendancePresence(
  db: Db,
  ctx: Ctx,
  sessionId: string,
  personId: string,
  presence: string,
) {
  
    return attendanceTwigga.upsertAttendancePresenceTwigga(
      ctx,
      sessionId,
      personId,
      presence,
    );
}

export async function insertCorrectionRequest(
  db: Db,
  ctx: Ctx,
  body: CreateCorrectionRequestBody,
) {
  
    return attendanceTwigga.insertCorrectionRequestTwigga(ctx, body);
}

export async function getCorrectionRequest(db: Db, ctx: Ctx, id: string) {
  
    return attendanceTwigga.getCorrectionRequestTwigga(ctx, id);
}

export async function listCorrectionRequests(
  db: Db,
  ctx: Ctx,
  query: ListCorrectionRequestsQuery,
) {
  
    return attendanceTwigga.listCorrectionRequestsTwigga(ctx, query);
}

export async function resolveCorrectionRequestRow(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'approved' | 'rejected',
  resolutionNote?: string,
) {
  
    await attendanceTwigga.resolveCorrectionRequestRowTwigga(
      ctx,
      id,
      status,
      resolutionNote,
    );
    return;
}

export async function findOpenCorrectionForPersonSession(
  db: Db,
  personId: string,
  sessionId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return null;
    return attendanceTwigga.findOpenCorrectionForPersonSessionTwigga(
      ctx,
      personId,
      sessionId,
    );
}

/** Distinct service dates with finalized sessions in range. */
export async function listFinalizedServiceDates(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listFinalizedServiceDatesTwigga(ctx, from, to);
}

/** Finalized sessions in a window — one row per session for member calendar / corrections. */
export async function listFinalizedSessionsInWindow(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listFinalizedSessionsInWindowTwigga(ctx, from, to);
}

/** One finalized session per service date (latest finalized), for day→session links. */
export async function listFinalizedSessionIdsByDate(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listFinalizedSessionIdsByDateTwigga(ctx, from, to);
}

export async function listPersonPresenceByDate(
  db: Db,
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listPersonPresenceByDateTwigga(
      ctx,
      personId,
      from,
      to,
    );
}

/** Presence for a person keyed by attendance session (for correction CTAs). */
export async function listPersonPresenceBySession(
  db: Db,
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listPersonPresenceBySessionTwigga(
      ctx,
      personId,
      from,
      to,
    );
}

export async function listPersonAbsenceNoticeDates(
  db: Db,
  ctx: Ctx,
  personId: string,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.listPersonAbsenceNoticeDatesTwigga(
      ctx,
      personId,
      from,
      to,
    );
}

export async function findHouseholdIdForPerson(db: Db, ctx: Ctx, personId: string) {
  
    return attendanceTwigga.findHouseholdIdForPersonTwigga(ctx, personId);
}

export async function isPersonInHousehold(
  db: Db,
  ctx: Ctx,
  householdId: string,
  personId: string,
) {
  
    return attendanceTwigga.isPersonInHouseholdTwigga(
      ctx,
      householdId,
      personId,
    );
}

export async function getHouseholdAttendanceBundle(
  db: Db,
  ctx: Ctx,
  householdId: string,
  from: string,
  to: string,
) {
  
    return attendanceTwigga.getHouseholdAttendanceBundleTwigga(
      ctx,
      householdId,
      from,
      to,
    );
}

export async function leadershipAttendanceStats(
  db: Db,
  ctx: Ctx,
  opts: { from?: string; to?: string; unitId?: string; followUpOnly?: boolean },
) {
  
    return attendanceTwigga.leadershipAttendanceStatsTwigga(ctx, opts);
}
