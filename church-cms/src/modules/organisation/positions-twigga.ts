import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { allocateChurchCodeTwigga } from './units-twigga';
import type {
  CreateAppointmentBody,
  CreatePositionBody,
  CreateProgrammeBody,
  ListAppointmentsQuery,
  ListPositionsQuery,
  UpdatePositionBody,
} from './schemas';

const PROGRAMMES = 'programmes';
const POSITIONS = 'positions';
const APPOINTMENTS = 'appointments';

export type ProgrammeDoc = {
  id: string;
  churchId: string;
  ministryUnitId: string;
  name: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PositionDoc = {
  id: string;
  churchId: string;
  code: string;
  title: string;
  description: string | null;
  organisationalUnitId: string | null;
  reportsToPositionId: string | null;
  status: string;
  occupancyPolicy: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type AppointmentHistoryDoc = {
  id: string;
  appointmentId: string;
  changeType: string;
  changedByUserId: string | null;
  changedAt: string;
  reason: string | null;
};

export type AppointmentDoc = {
  id: string;
  churchId: string;
  positionId: string;
  personId: string;
  organisationalUnitId: string | null;
  appointmentKind: string;
  notes: string | null;
  appointedByUserId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  history: AppointmentHistoryDoc[];
};

function programmesPath(churchId: string) {
  return churchCollection(churchId, PROGRAMMES);
}
function positionsPath(churchId: string) {
  return churchCollection(churchId, POSITIONS);
}
function appointmentsPath(churchId: string) {
  return churchCollection(churchId, APPOINTMENTS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function toProgramme(fields: Record<string, unknown>): ProgrammeDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    ministryUnitId: String(fields.ministryUnitId),
    name: String(fields.name),
    status: String(fields.status),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function programmeRow(doc: ProgrammeDoc) {
  return {
    ...doc,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

function toPosition(fields: Record<string, unknown>): PositionDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    code: String(fields.code),
    title: String(fields.title),
    description: asString(fields.description),
    organisationalUnitId: asString(fields.organisationalUnitId),
    reportsToPositionId: asString(fields.reportsToPositionId),
    status: String(fields.status),
    occupancyPolicy: String(fields.occupancyPolicy ?? 'single'),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function positionRow(doc: PositionDoc) {
  return {
    ...doc,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

function toAppointment(fields: Record<string, unknown>): AppointmentDoc {
  const history = Array.isArray(fields.history) ? fields.history : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    positionId: String(fields.positionId),
    personId: String(fields.personId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    appointmentKind: String(fields.appointmentKind ?? 'substantive'),
    notes: asString(fields.notes),
    appointedByUserId: asString(fields.appointedByUserId),
    effectiveFrom: String(fields.effectiveFrom),
    effectiveTo: asString(fields.effectiveTo),
    status: String(fields.status),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    history: history
      .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
      .map((h) => ({
        id: String(h.id),
        appointmentId: String(h.appointmentId ?? fields.id),
        changeType: String(h.changeType),
        changedByUserId: asString(h.changedByUserId),
        changedAt: String(h.changedAt),
        reason: asString(h.reason),
      })),
  };
}

function appointmentRow(doc: AppointmentDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    positionId: doc.positionId,
    personId: doc.personId,
    organisationalUnitId: doc.organisationalUnitId,
    appointmentKind: doc.appointmentKind,
    notes: doc.notes,
    appointedByUserId: doc.appointedByUserId,
    effectiveFrom: doc.effectiveFrom,
    effectiveTo: doc.effectiveTo,
    status: doc.status,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function insertProgrammeTwigga(
  ctx: Ctx,
  body: CreateProgrammeBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(programmesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    ministryUnitId: body.ministryUnitId,
    name: body.name,
    status: body.status ?? 'active',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getProgrammeTwigga(ctx: Ctx, programmeId: string) {
  const fields = await twiggaGetDocument(
    programmesPath(ctx.churchId),
    programmeId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return programmeRow(toProgramme(fields));
}

export async function listProgrammesForUnitTwigga(
  ctx: Ctx,
  ministryUnitId: string,
) {
  const rows = await twiggaQueryDocuments(programmesPath(ctx.churchId), {
    filters: [{ fieldPath: 'ministryUnitId', op: '==', value: ministryUnitId }],
    limit: 200,
    orderBy: [{ fieldPath: 'name', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toProgramme(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(programmeRow);
}

export async function updateProgrammeTwigga(
  ctx: Ctx,
  programmeId: string,
  body: { name?: string; status?: string },
) {
  const current = await getProgrammeTwigga(ctx, programmeId);
  if (!current) return;
  await twiggaSetDocument(programmesPath(ctx.churchId), programmeId, {
    id: current.id,
    churchId: current.churchId,
    ministryUnitId: current.ministryUnitId,
    name: body.name ?? current.name,
    status: body.status ?? current.status,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: current.createdBy,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
  });
}

export async function listPositionsTwigga(
  ctx: Ctx,
  query: ListPositionsQuery,
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.status) {
    filters.push({ fieldPath: 'status', op: '==', value: query.status });
  }
  const rows = await twiggaQueryDocuments(positionsPath(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'title', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPosition(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(positionRow);
}

export async function listAllPositionReportEdgesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(positionsPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPosition(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map((d) => ({ id: d.id, reportsToPositionId: d.reportsToPositionId }));
}

export async function getPositionTwigga(ctx: Ctx, positionId: string) {
  const fields = await twiggaGetDocument(
    positionsPath(ctx.churchId),
    positionId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return positionRow(toPosition(fields));
}

export async function insertPositionTwigga(
  ctx: Ctx,
  body: CreatePositionBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  const code = await allocateChurchCodeTwigga(ctx.churchId, 'pos');
  await twiggaSetDocument(positionsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    code,
    title: body.title,
    description: body.description ?? null,
    organisationalUnitId: body.organisationalUnitId ?? null,
    reportsToPositionId: body.reportsToPositionId ?? null,
    status: body.status ?? 'active',
    occupancyPolicy: body.occupancyPolicy ?? 'single',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function updatePositionTwigga(
  ctx: Ctx,
  positionId: string,
  body: UpdatePositionBody,
) {
  const current = await getPositionTwigga(ctx, positionId);
  if (!current) return;
  await twiggaSetDocument(positionsPath(ctx.churchId), positionId, {
    id: current.id,
    churchId: current.churchId,
    code: current.code,
    title: body.title ?? current.title,
    description:
      body.description !== undefined ? body.description : current.description,
    organisationalUnitId:
      body.organisationalUnitId !== undefined
        ? body.organisationalUnitId
        : current.organisationalUnitId,
    reportsToPositionId:
      body.reportsToPositionId !== undefined
        ? body.reportsToPositionId
        : current.reportsToPositionId,
    status: body.status ?? current.status,
    occupancyPolicy: body.occupancyPolicy ?? current.occupancyPolicy,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: current.createdBy,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
  });
}

export async function countActiveAppointmentsForPositionTwigga(
  ctx: Ctx,
  positionId: string,
) {
  const rows = await twiggaQueryDocuments(appointmentsPath(ctx.churchId), {
    filters: [
      { fieldPath: 'positionId', op: '==', value: positionId },
      { fieldPath: 'status', op: '==', value: 'active' },
    ],
    limit: 200,
  });
  return rows.filter((r) => {
    assertTenantDoc(ctx, r.fields);
    return !r.fields.deletedAt;
  }).length;
}

export async function listAppointmentsTwigga(
  ctx: Ctx,
  query: ListAppointmentsQuery,
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.status) {
    filters.push({ fieldPath: 'status', op: '==', value: query.status });
  }
  if (query.personId) {
    filters.push({ fieldPath: 'personId', op: '==', value: query.personId });
  }
  if (query.positionId) {
    filters.push({ fieldPath: 'positionId', op: '==', value: query.positionId });
  }
  const rows = await twiggaQueryDocuments(appointmentsPath(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'effectiveFrom', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toAppointment(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(appointmentRow);
}

export async function getAppointmentTwigga(ctx: Ctx, appointmentId: string) {
  const fields = await twiggaGetDocument(
    appointmentsPath(ctx.churchId),
    appointmentId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toAppointment(fields);
}

export async function getAppointmentByIdTwigga(
  ctx: Ctx,
  appointmentId: string,
) {
  const doc = await getAppointmentTwigga(ctx, appointmentId);
  return doc ? appointmentRow(doc) : null;
}

export async function insertAppointmentTwigga(
  ctx: Ctx,
  body: CreateAppointmentBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  const doc: AppointmentDoc = {
    id,
    churchId: ctx.churchId,
    positionId: body.positionId,
    personId: body.personId,
    organisationalUnitId: body.organisationalUnitId ?? null,
    appointmentKind: body.appointmentKind ?? 'substantive',
    notes: body.notes ?? null,
    appointedByUserId: ctx.actor.userAccountId,
    effectiveFrom: body.effectiveFrom,
    effectiveTo: body.effectiveTo ?? null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    history: [
      {
        id: newId(),
        appointmentId: id,
        changeType: 'appointed',
        changedByUserId: ctx.actor.userAccountId,
        changedAt: now,
        reason: null,
      },
    ],
  };
  await twiggaSetDocument(appointmentsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function listAppointmentHistoryTwigga(
  ctx: Ctx,
  appointmentId: string,
) {
  const doc = await getAppointmentTwigga(ctx, appointmentId);
  if (!doc) return [];
  return [...doc.history]
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt))
    .map((h) => ({
      id: h.id,
      appointmentId: h.appointmentId,
      changeType: h.changeType,
      changedByUserId: h.changedByUserId,
      changedAt: new Date(h.changedAt),
      reason: h.reason,
    }));
}

export async function endAppointmentTwigga(
  ctx: Ctx,
  appointmentId: string,
  effectiveTo: string,
  reason?: string,
) {
  const current = await getAppointmentTwigga(ctx, appointmentId);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(appointmentsPath(ctx.churchId), appointmentId, {
    ...current,
    status: 'ended',
    effectiveTo,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
    history: [
      ...current.history,
      {
        id: newId(),
        appointmentId,
        changeType: 'ended',
        changedByUserId: ctx.actor.userAccountId,
        changedAt: now,
        reason: reason ?? null,
      },
    ],
  });
}
