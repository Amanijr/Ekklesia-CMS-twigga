import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type {
  CreateAppointmentRequestBody,
  CreateDelegationBody,
  CreateMeetingMinutesBody,
  CreateSavedReportBody,
  ListApprovalsQuery,
  ListDelegationsQuery,
} from './schemas';

const APPROVALS = 'approval_requests';
const DELEGATIONS = 'delegations';
const APPOINTMENT_REQUESTS = 'appointment_requests';
const MINUTES = 'meeting_minutes';
const REPORTS = 'saved_reports';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

type ApprovalActionDoc = {
  id: string;
  approvalRequestId: string;
  actorUserId: string;
  action: string;
  note: string | null;
  actedAt: string;
};

type ApprovalDoc = {
  id: string;
  churchId: string;
  subjectType: string;
  subjectId: string;
  requestedByUserId: string;
  status: string;
  currentStep: number;
  submissionNote: string | null;
  attachmentMediaId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  actions: ApprovalActionDoc[];
};

function approvalsPath(churchId: string) {
  return churchCollection(churchId, APPROVALS);
}

function toApproval(fields: Record<string, unknown>): ApprovalDoc {
  const actions = Array.isArray(fields.actions) ? fields.actions : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    subjectType: String(fields.subjectType),
    subjectId: String(fields.subjectId),
    requestedByUserId: String(fields.requestedByUserId),
    status: String(fields.status),
    currentStep: Number(fields.currentStep ?? 1),
    submissionNote: asString(fields.submissionNote),
    attachmentMediaId: asString(fields.attachmentMediaId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    actions: actions
      .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
      .map((a) => ({
        id: String(a.id),
        approvalRequestId: String(a.approvalRequestId ?? fields.id),
        actorUserId: String(a.actorUserId),
        action: String(a.action),
        note: asString(a.note),
        actedAt: String(a.actedAt),
      })),
  };
}

function approvalRow(doc: ApprovalDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    subjectType: doc.subjectType,
    subjectId: doc.subjectId,
    requestedByUserId: doc.requestedByUserId,
    status: doc.status,
    currentStep: doc.currentStep,
    submissionNote: doc.submissionNote,
    attachmentMediaId: doc.attachmentMediaId,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

async function loadApproval(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(approvalsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toApproval(fields);
}

export async function insertApprovalRequestTwigga(
  ctx: Ctx,
  subjectType: string,
  subjectId: string,
  opts?: { submissionNote?: string; attachmentMediaId?: string },
) {
  const id = newId();
  const now = new Date().toISOString();
  const doc: ApprovalDoc = {
    id,
    churchId: ctx.churchId,
    subjectType,
    subjectId,
    requestedByUserId: ctx.actor.userAccountId,
    status: 'pending',
    currentStep: 1,
    submissionNote: opts?.submissionNote ?? null,
    attachmentMediaId: opts?.attachmentMediaId ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    actions: [
      {
        id: newId(),
        approvalRequestId: id,
        actorUserId: ctx.actor.userAccountId,
        action: 'submit',
        note: opts?.submissionNote ?? null,
        actedAt: now,
      },
    ],
  };
  await twiggaSetDocument(approvalsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function listApprovalRequestsTwigga(
  ctx: Ctx,
  query: ListApprovalsQuery,
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.status && query.status !== 'all') {
    filters.push({ fieldPath: 'status', op: '==', value: query.status });
  }
  if (query.mine) {
    filters.push({
      fieldPath: 'requestedByUserId',
      op: '==',
      value: ctx.actor.userAccountId,
    });
  }
  const rows = await twiggaQueryDocuments(approvalsPath(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toApproval(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(approvalRow);
}

export async function getApprovalRequestTwigga(ctx: Ctx, id: string) {
  const doc = await loadApproval(ctx, id);
  return doc ? approvalRow(doc) : null;
}

export async function findPendingApprovalBySubjectTwigga(
  ctx: Ctx,
  subjectType: string,
  subjectId: string,
) {
  const rows = await twiggaQueryDocuments(approvalsPath(ctx.churchId), {
    filters: [
      { fieldPath: 'subjectType', op: '==', value: subjectType },
      { fieldPath: 'subjectId', op: '==', value: subjectId },
      { fieldPath: 'status', op: '==', value: 'pending' },
    ],
    limit: 5,
  });
  const match = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toApproval(r.fields);
    })
    .find((d) => !d.deletedAt);
  return match ? approvalRow(match) : null;
}

export async function cancelApprovalRequestTwigga(
  ctx: Ctx,
  approvalId: string,
  note?: string,
) {
  const current = await loadApproval(ctx, approvalId);
  if (!current || current.status !== 'pending') return;
  const now = new Date().toISOString();
  current.actions.push({
    id: newId(),
    approvalRequestId: approvalId,
    actorUserId: ctx.actor.userAccountId,
    action: 'cancel',
    note: note ?? null,
    actedAt: now,
  });
  current.status = 'cancelled';
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await twiggaSetDocument(approvalsPath(ctx.churchId), approvalId, {
    ...current,
  });
}

export async function recordApprovalDecisionTwigga(
  ctx: Ctx,
  approvalId: string,
  action: 'approve' | 'request_changes' | 'reject',
  note: string | undefined,
) {
  const current = await loadApproval(ctx, approvalId);
  if (!current) return;
  const now = new Date().toISOString();
  current.actions.push({
    id: newId(),
    approvalRequestId: approvalId,
    actorUserId: ctx.actor.userAccountId,
    action,
    note: note ?? null,
    actedAt: now,
  });
  current.status =
    action === 'approve'
      ? 'approved'
      : action === 'request_changes'
        ? 'changes_requested'
        : 'rejected';
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await twiggaSetDocument(approvalsPath(ctx.churchId), approvalId, {
    ...current,
  });
}

export async function listApprovalActionsForRequestsTwigga(
  ctx: Ctx,
  approvalIds: readonly string[],
) {
  const out: Array<{
    id: string;
    approvalRequestId: string;
    actorUserId: string;
    action: string;
    note: string | null;
    actedAt: Date;
  }> = [];
  const docs = await mapWithConcurrency([...approvalIds], (id) =>
    loadApproval(ctx, id),
  );
  for (const doc of docs) {
    if (!doc) continue;
    for (const a of doc.actions) {
      out.push({
        id: a.id,
        approvalRequestId: a.approvalRequestId,
        actorUserId: a.actorUserId,
        action: a.action,
        note: a.note,
        actedAt: new Date(a.actedAt),
      });
    }
  }
  return out.sort((a, b) => a.actedAt.getTime() - b.actedAt.getTime());
}

export async function listApprovalsForSubjectsTwigga(
  ctx: Ctx,
  subjectType: string,
  subjectIds: readonly string[],
) {
  if (subjectIds.length === 0) return [];
  const wanted = new Set(subjectIds);
  const rows = await twiggaQueryDocuments(approvalsPath(ctx.churchId), {
    filters: [{ fieldPath: 'subjectType', op: '==', value: subjectType }],
    limit: 200,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toApproval(r.fields);
    })
    .filter((d) => !d.deletedAt && wanted.has(d.subjectId))
    .map(approvalRow);
}

type DelegationDoc = {
  id: string;
  churchId: string;
  delegatorUserId: string;
  delegateUserId: string;
  grants: unknown;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function delegationsPath(churchId: string) {
  return churchCollection(churchId, DELEGATIONS);
}

function toDelegation(fields: Record<string, unknown>): DelegationDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    delegatorUserId: String(fields.delegatorUserId),
    delegateUserId: String(fields.delegateUserId),
    grants: fields.grants ?? [],
    effectiveFrom: String(fields.effectiveFrom),
    effectiveTo: asString(fields.effectiveTo),
    status: String(fields.status),
    reason: asString(fields.reason),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function delegationRow(doc: DelegationDoc) {
  return {
    ...doc,
    effectiveFrom: new Date(doc.effectiveFrom),
    effectiveTo: doc.effectiveTo ? new Date(doc.effectiveTo) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function listDelegationsTwigga(
  ctx: Ctx,
  query: ListDelegationsQuery,
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.status) {
    filters.push({ fieldPath: 'status', op: '==', value: query.status });
  }
  const rows = await twiggaQueryDocuments(delegationsPath(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'effectiveFrom', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toDelegation(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(delegationRow);
}

export async function getDelegationTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(delegationsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return delegationRow(toDelegation(fields));
}

export async function insertDelegationTwigga(
  ctx: Ctx,
  body: CreateDelegationBody,
) {
  const id = newId();
  const from = new Date(body.effectiveFrom);
  const to = body.effectiveTo ? new Date(body.effectiveTo) : null;
  const now = new Date();
  const status =
    from <= now && (!to || to >= now)
      ? 'active'
      : from > now
        ? 'scheduled'
        : 'ended';
  const stamp = now.toISOString();
  await twiggaSetDocument(delegationsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    delegatorUserId: ctx.actor.userAccountId,
    delegateUserId: body.delegateUserId,
    grants: body.grants,
    effectiveFrom: from.toISOString(),
    effectiveTo: to ? to.toISOString() : null,
    status,
    reason: body.reason ?? null,
    createdAt: stamp,
    updatedAt: stamp,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function revokeDelegationTwigga(ctx: Ctx, id: string) {
  const current = await getDelegationTwigga(ctx, id);
  if (!current) return;
  await twiggaSetDocument(delegationsPath(ctx.churchId), id, {
    id: current.id,
    churchId: current.churchId,
    delegatorUserId: current.delegatorUserId,
    delegateUserId: current.delegateUserId,
    grants: current.grants,
    effectiveFrom: current.effectiveFrom.toISOString(),
    effectiveTo: new Date().toISOString(),
    status: 'revoked',
    reason: current.reason,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: current.createdBy,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
  });
}

export async function listActiveDelegationsTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(delegationsPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'active' }],
    limit: 100,
    orderBy: [{ fieldPath: 'effectiveFrom', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toDelegation(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(delegationRow);
}

type AppointmentRequestDoc = {
  id: string;
  churchId: string;
  positionId: string;
  personId: string;
  organisationalUnitId: string | null;
  requestedByUserId: string;
  status: string;
  reason: string | null;
  decisionNote: string | null;
  decidedByUserId: string | null;
  resultingAppointmentId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function apptReqPath(churchId: string) {
  return churchCollection(churchId, APPOINTMENT_REQUESTS);
}

function toApptReq(fields: Record<string, unknown>): AppointmentRequestDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    positionId: String(fields.positionId),
    personId: String(fields.personId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    requestedByUserId: String(fields.requestedByUserId),
    status: String(fields.status),
    reason: asString(fields.reason),
    decisionNote: asString(fields.decisionNote),
    decidedByUserId: asString(fields.decidedByUserId),
    resultingAppointmentId: asString(fields.resultingAppointmentId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function apptReqRow(doc: AppointmentRequestDoc) {
  return {
    ...doc,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function insertAppointmentRequestTwigga(
  ctx: Ctx,
  body: CreateAppointmentRequestBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(apptReqPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    positionId: body.positionId,
    personId: body.personId,
    organisationalUnitId: body.organisationalUnitId ?? null,
    requestedByUserId: ctx.actor.userAccountId,
    status: 'pending',
    reason: body.reason ?? null,
    decisionNote: null,
    decidedByUserId: null,
    resultingAppointmentId: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getAppointmentRequestTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(apptReqPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return apptReqRow(toApptReq(fields));
}

export async function listAppointmentRequestsTwigga(
  ctx: Ctx,
  status = 'pending',
) {
  const rows = await twiggaQueryDocuments(apptReqPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: status }],
    limit: 100,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toApptReq(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(apptReqRow);
}

export async function decideAppointmentRequestRowTwigga(
  ctx: Ctx,
  id: string,
  status: 'approved' | 'rejected',
  note: string | undefined,
  resultingAppointmentId?: string,
) {
  const current = await getAppointmentRequestTwigga(ctx, id);
  if (!current) return;
  await twiggaSetDocument(apptReqPath(ctx.churchId), id, {
    ...current,
    status,
    decisionNote: note ?? null,
    decidedByUserId: ctx.actor.userAccountId,
    resultingAppointmentId: resultingAppointmentId ?? null,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
    updatedBy: ctx.actor.userAccountId,
  });
}

type MinutesDoc = {
  id: string;
  churchId: string;
  organisationalUnitId: string | null;
  title: string;
  meetingDate: string;
  body: string;
  attendees: unknown;
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function minutesPath(churchId: string) {
  return churchCollection(churchId, MINUTES);
}

function toMinutes(fields: Record<string, unknown>): MinutesDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    title: String(fields.title),
    meetingDate: String(fields.meetingDate),
    body: String(fields.body),
    attendees: fields.attendees ?? [],
    status: String(fields.status),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function minutesRow(doc: MinutesDoc) {
  return {
    ...doc,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function insertMeetingMinutesTwigga(
  ctx: Ctx,
  body: CreateMeetingMinutesBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(minutesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    organisationalUnitId: body.organisationalUnitId ?? null,
    title: body.title,
    meetingDate: body.meetingDate,
    body: body.body,
    attendees: body.attendees ?? [],
    status: body.status ?? 'draft',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getMeetingMinutesTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(minutesPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return minutesRow(toMinutes(fields));
}

export async function listMeetingMinutesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(minutesPath(ctx.churchId), {
    limit: 100,
    orderBy: [{ fieldPath: 'meetingDate', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMinutes(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(minutesRow);
}

type SavedReportDoc = {
  id: string;
  churchId: string;
  name: string;
  reportId: string;
  filters: unknown;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function reportsPath(churchId: string) {
  return churchCollection(churchId, REPORTS);
}

function toSavedReport(fields: Record<string, unknown>): SavedReportDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    name: String(fields.name),
    reportId: String(fields.reportId),
    filters: fields.filters ?? {},
    createdByUserId: String(fields.createdByUserId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function savedReportRow(doc: SavedReportDoc) {
  return {
    ...doc,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function insertSavedReportTwigga(
  ctx: Ctx,
  body: CreateSavedReportBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(reportsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    name: body.name,
    reportId: body.reportId,
    filters: body.filters ?? {},
    createdByUserId: ctx.actor.userAccountId,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function listSavedReportsTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(reportsPath(ctx.churchId), {
    limit: 200,
    orderBy: [{ fieldPath: 'name', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toSavedReport(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(savedReportRow);
}

export async function getSavedReportTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(reportsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return savedReportRow(toSavedReport(fields));
}
