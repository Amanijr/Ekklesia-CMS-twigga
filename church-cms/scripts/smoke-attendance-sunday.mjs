#!/usr/bin/env node
/**
 * Sunday attendance flow smoke.
 *
 * DB path (always): open → upsert record → batch → finalize → day aggregate →
 * reopen → record again → finalize → correction request → approve on finalized.
 *
 * Optional HTTP (BASE_URL or APP_URL + ALLOW_DEV_AUTH=1 + pnpm dev):
 *   same lifecycle against live APIs with x-dev headers.
 *
 * Usage:
 *   pnpm db:smoke:attendance-sunday
 *   BASE_URL=http://127.0.0.1:3000 pnpm db:smoke:attendance-sunday
 */
import { createRequire } from 'node:module';

const databaseUrl =
  process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5432/church_cms';
const baseUrl = (
  process.env.BASE_URL ||
  process.env.APP_URL ||
  process.env.PILOT_BASE_URL ||
  ''
).replace(/\/$/, '');

const require = createRequire(import.meta.url);
let Pool;
try {
  ({ Pool } = require('pg'));
} catch {
  ({ Pool } = require('/tmp/pg-full/node_modules/pg'));
}

const churchId = '11111111-1111-1111-1111-111111111111';
const actorId = 'cccccccc-0001-0001-0001-000000000001';
const memberUserId = 'cccccccc-0001-0001-0001-000000000002';
const person1 = 'dddddddd-0001-0001-0001-000000000001';
const person2 = 'dddddddd-0001-0001-0001-000000000002';
const person3 = 'dddddddd-0001-0001-0001-000000000003';

const id = () => crypto.randomUUID();

const ADMIN_HEADERS = {
  'content-type': 'application/json',
  'x-dev-user-id': actorId,
  'x-dev-church-id': churchId,
  'x-dev-person-id': person1,
  'x-dev-permissions':
    'events:read,events:write,attendance:read,attendance:record,attendance:correct_resolve',
};

const MEMBER_HEADERS = {
  'content-type': 'application/json',
  'x-dev-user-id': memberUserId,
  'x-dev-church-id': churchId,
  'x-dev-person-id': person2,
  'x-dev-permissions':
    'attendance:check_in_self,attendance:correct_request,attendance:read',
};

async function assertOk(res, label) {
  if (!res.ok) {
    throw new Error(`${label} ${res.status}: ${await res.text()}`);
  }
  return res.json().catch(() => ({}));
}

async function runDbSmoke(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.church_id', $1, true)`, [churchId]);

    const eventId = id();
    const sessionId = id();
    const record1Id = id();
    const record2Id = id();
    const record3Id = id();
    const aggregateId = id();
    const correctionId = id();
    const today = new Date().toISOString().slice(0, 10);

    // 1) Open session (qr_mixed / roll-call capable)
    await client.query(
      `INSERT INTO events (
         id, church_id, title, service_date, status, created_by, updated_by
       ) VALUES ($1, $2, 'Smoke Sunday Flow', $3, 'scheduled', $4, $4)`,
      [eventId, churchId, today, actorId],
    );
    await client.query(
      `INSERT INTO attendance_sessions (
         id, church_id, event_id, mode, status, created_by, updated_by
       ) VALUES ($1, $2, $3, 'qr_mixed', 'open', $4, $4)`,
      [sessionId, churchId, eventId, actorId],
    );

    // 2) Upsert single record (create)
    await client.query(
      `INSERT INTO attendance_records (
         id, session_id, person_id, presence, source, created_by, updated_by
       ) VALUES ($1, $2, $3, 'present', 'roll_call', $4, $4)`,
      [record1Id, sessionId, person1, actorId],
    );
    // 3) Upsert same person → late
    await client.query(
      `INSERT INTO attendance_records (
         id, session_id, person_id, presence, source, created_by, updated_by
       ) VALUES ($1, $2, $3, 'late', 'roll_call', $4, $4)
       ON CONFLICT (session_id, person_id) DO UPDATE
         SET presence = EXCLUDED.presence,
             source = EXCLUDED.source,
             checked_in_at = now(),
             updated_by = EXCLUDED.updated_by,
             updated_at = now(),
             deleted_at = NULL`,
      [id(), sessionId, person1, actorId],
    );

    // 4) Batch upsert (two more people)
    await client.query(
      `INSERT INTO attendance_records (
         id, session_id, person_id, presence, source, created_by, updated_by
       ) VALUES
         ($1, $3, $4, 'present', 'roll_call', $6, $6),
         ($2, $3, $5, 'present', 'qr', $6, $6)
       ON CONFLICT (session_id, person_id) DO UPDATE
         SET presence = EXCLUDED.presence,
             source = EXCLUDED.source,
             checked_in_at = now(),
             updated_by = EXCLUDED.updated_by,
             updated_at = now(),
             deleted_at = NULL`,
      [record2Id, record3Id, sessionId, person2, person3, actorId],
    );

    // 5) Finalize + day aggregate
    await client.query(
      `UPDATE attendance_sessions
          SET status = 'finalized', finalized_at = now(), updated_by = $2, updated_at = now()
        WHERE id = $1`,
      [sessionId, actorId],
    );
    await client.query(
      `INSERT INTO attendance_day_aggregates (
         id, church_id, service_date, total_count, breakdown, created_by, updated_by
       ) VALUES ($1, $2, $3, 3, $4::jsonb, $5, $5)
       ON CONFLICT (church_id, service_date) DO UPDATE
         SET total_count = EXCLUDED.total_count,
             breakdown = EXCLUDED.breakdown,
             updated_by = EXCLUDED.updated_by,
             updated_at = now()`,
      [
        aggregateId,
        churchId,
        today,
        JSON.stringify({ [sessionId]: 3 }),
        actorId,
      ],
    );

    // 6) Reopen → record again → finalize
    await client.query(
      `UPDATE attendance_sessions
          SET status = 'open', finalized_at = NULL, updated_by = $2, updated_at = now()
        WHERE id = $1`,
      [sessionId, actorId],
    );
    await client.query(
      `UPDATE attendance_records
          SET presence = 'present', source = 'manual', updated_by = $3, updated_at = now()
        WHERE session_id = $1 AND person_id = $2 AND deleted_at IS NULL`,
      [sessionId, person1, actorId],
    );
    await client.query(
      `UPDATE attendance_sessions
          SET status = 'finalized', finalized_at = now(), updated_by = $2, updated_at = now()
        WHERE id = $1`,
      [sessionId, actorId],
    );

    // 7) Correction request + approve on finalized (no reopen)
    await client.query(
      `INSERT INTO attendance_correction_requests (
         id, person_id, session_id, requested_presence, status, note, created_by, updated_by
       ) VALUES ($1, $2, $3, 'late', 'pending', 'smoke correction', $4, $4)`,
      [correctionId, person2, sessionId, memberUserId],
    );
    await client.query(
      `UPDATE attendance_records
          SET presence = 'late', source = 'manual', updated_by = $3, updated_at = now()
        WHERE session_id = $1 AND person_id = $2 AND deleted_at IS NULL`,
      [sessionId, person2, actorId],
    );
    await client.query(
      `UPDATE attendance_correction_requests
          SET status = 'approved',
              resolution_note = 'smoke approved',
              resolved_by_user_id = $2,
              resolved_at = now(),
              updated_by = $2,
              updated_at = now()
        WHERE id = $1`,
      [correctionId, actorId],
    );
    await client.query(
      `UPDATE attendance_day_aggregates
          SET total_count = 3,
              breakdown = $3::jsonb,
              updated_by = $4,
              updated_at = now()
        WHERE church_id = $1 AND service_date = $2 AND deleted_at IS NULL`,
      [churchId, today, JSON.stringify({ [sessionId]: 3 }), actorId],
    );

    const check = await client.query(
      `SELECT s.status AS session_status,
              s.finalized_at IS NOT NULL AS is_finalized,
              (SELECT count(*)::int FROM attendance_records ar
                WHERE ar.session_id = s.id AND ar.deleted_at IS NULL) AS records,
              (SELECT ar.presence FROM attendance_records ar
                WHERE ar.session_id = s.id AND ar.person_id = $2 AND ar.deleted_at IS NULL) AS person1_presence,
              (SELECT ar.presence FROM attendance_records ar
                WHERE ar.session_id = s.id AND ar.person_id = $3 AND ar.deleted_at IS NULL) AS person2_presence,
              (SELECT c.status FROM attendance_correction_requests c WHERE c.id = $4) AS correction_status,
              (SELECT a.total_count FROM attendance_day_aggregates a
                WHERE a.church_id = s.church_id AND a.service_date = e.service_date
                  AND a.deleted_at IS NULL) AS day_total
       FROM attendance_sessions s
       JOIN events e ON e.id = s.event_id
       WHERE s.id = $1`,
      [sessionId, person1, person2, correctionId],
    );

    const row = check.rows[0];
    if (
      row?.session_status !== 'finalized' ||
      Number(row?.records) !== 3 ||
      row?.person1_presence !== 'present' ||
      row?.person2_presence !== 'late' ||
      row?.correction_status !== 'approved' ||
      Number(row?.day_total) !== 3
    ) {
      throw new Error(`unexpected DB state: ${JSON.stringify(row)}`);
    }

    await client.query('COMMIT');
    console.log('SMOKE_ATTENDANCE_SUNDAY_DB_OK', {
      sessionId,
      eventId,
      ...row,
    });
    return { eventId, sessionId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function runHttpSmoke() {
  const today = new Date().toISOString().slice(0, 10);

  const createdEvent = await assertOk(
    await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        title: `Smoke Sunday HTTP ${today}`,
        serviceDate: today,
        eventTypeCode: 'sunday_service',
      }),
    }),
    'create event',
  );
  const eventId = createdEvent?.data?.id;
  if (!eventId) throw new Error('create event missing id');

  const opened = await assertOk(
    await fetch(`${baseUrl}/api/v1/events/${eventId}/attendance-sessions`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ mode: 'qr_mixed' }),
    }),
    'open session',
  );
  const sessionId = opened?.data?.id;
  if (!sessionId) throw new Error('open session missing id');

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/records`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        personId: person1,
        presence: 'present',
        source: 'roll_call',
      }),
    }),
    'upsert record',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/records`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        personId: person1,
        presence: 'late',
        source: 'roll_call',
      }),
    }),
    'upsert record → late',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/records`, {
      method: 'PUT',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        items: [
          { personId: person2, presence: 'present', source: 'roll_call' },
          { personId: person3, presence: 'present', source: 'qr' },
        ],
      }),
    }),
    'batch records',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/finalize`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
    }),
    'finalize',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/reopen`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
    }),
    'reopen',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/records`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
      body: JSON.stringify({
        personId: person1,
        presence: 'present',
        source: 'manual',
      }),
    }),
    'record after reopen',
  );

  await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/finalize`, {
      method: 'POST',
      headers: ADMIN_HEADERS,
    }),
    'finalize again',
  );

  const correction = await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance/correction-requests`, {
      method: 'POST',
      headers: MEMBER_HEADERS,
      body: JSON.stringify({
        personId: person2,
        sessionId,
        requestedPresence: 'late',
        note: 'smoke http correction',
      }),
    }),
    'correction request',
  );
  const correctionId = correction?.data?.id;
  if (!correctionId) throw new Error('correction missing id');

  await assertOk(
    await fetch(
      `${baseUrl}/api/v1/attendance/correction-requests/${correctionId}/resolve`,
      {
        method: 'POST',
        headers: ADMIN_HEADERS,
        body: JSON.stringify({
          action: 'approve',
          resolutionNote: 'smoke http approved',
        }),
      },
    ),
    'correction approve on finalized',
  );

  const records = await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance-sessions/${sessionId}/records`, {
      headers: ADMIN_HEADERS,
    }),
    'list records',
  );
  const me = await assertOk(
    await fetch(`${baseUrl}/api/v1/attendance/me`, {
      headers: MEMBER_HEADERS,
    }),
    'attendance/me',
  );

  const person2Row = (records?.data ?? []).find((r) => r.personId === person2);
  if (person2Row?.presence !== 'late') {
    throw new Error(
      `expected person2 late after approve, got ${JSON.stringify(person2Row)}`,
    );
  }

  console.log('SMOKE_ATTENDANCE_SUNDAY_HTTP_OK', {
    eventId,
    sessionId,
    correctionId,
    recordCount: (records?.data ?? []).length,
    meBand: me?.data?.band ?? me?.data?.progress?.band ?? null,
  });
}

async function main() {
  const pool = new Pool({ connectionString: databaseUrl });
  try {
    await runDbSmoke(pool);
    if (baseUrl) {
      await runHttpSmoke();
    } else {
      console.log(
        'SMOKE_ATTENDANCE_SUNDAY_HTTP_SKIPPED',
        'set BASE_URL or APP_URL (and run pnpm dev with ALLOW_DEV_AUTH=1) for API path',
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('SMOKE_ATTENDANCE_SUNDAY_FAIL', error);
  process.exitCode = 1;
});
