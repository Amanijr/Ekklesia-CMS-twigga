import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const PARTICIPATIONS = 'participations';
const REQUESTS = 'participation_requests';

export type ParticipationDoc = {
  id: string;
  churchId: string;
  organisationalUnitId: string;
  personId: string;
  roleInUnit: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    changedByUserId: string | null;
    effectiveAt: string;
  }>;
};

export type ParticipationRequestDoc = {
  id: string;
  churchId: string;
  organisationalUnitId: string;
  personId: string;
  status: string;
  decidedByUserId: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function participationsPath(churchId: string): string {
  return churchCollection(churchId, PARTICIPATIONS);
}

function requestsPath(churchId: string): string {
  return churchCollection(churchId, REQUESTS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toParticipationDoc(
  fields: Record<string, unknown>,
): ParticipationDoc {
  const historyRaw = Array.isArray(fields.history) ? fields.history : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    organisationalUnitId: String(fields.organisationalUnitId),
    personId: String(fields.personId),
    roleInUnit: asString(fields.roleInUnit),
    effectiveFrom: String(fields.effectiveFrom),
    effectiveTo: asString(fields.effectiveTo),
    status: String(fields.status),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    history: historyRaw
      .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
      .map((h) => ({
        id: String(h.id),
        fromStatus: asString(h.fromStatus),
        toStatus: String(h.toStatus),
        changedByUserId: asString(h.changedByUserId),
        effectiveAt: String(h.effectiveAt),
      })),
  };
}

export function participationRowFromDoc(doc: ParticipationDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    organisationalUnitId: doc.organisationalUnitId,
    personId: doc.personId,
    roleInUnit: doc.roleInUnit,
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

function toRequestDoc(fields: Record<string, unknown>): ParticipationRequestDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    organisationalUnitId: String(fields.organisationalUnitId),
    personId: String(fields.personId),
    status: String(fields.status),
    decidedByUserId: asString(fields.decidedByUserId),
    decidedAt: asString(fields.decidedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function requestRowFromDoc(doc: ParticipationRequestDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    organisationalUnitId: doc.organisationalUnitId,
    personId: doc.personId,
    status: doc.status,
    decidedByUserId: doc.decidedByUserId,
    decidedAt: doc.decidedAt ? new Date(doc.decidedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function getParticipationTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(participationsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toParticipationDoc(fields);
}

export async function listParticipationsForUnitTwigga(
  ctx: Ctx,
  organisationalUnitId: string,
) {
  const rows = await twiggaQueryDocuments(participationsPath(ctx.churchId), {
    filters: [
      {
        fieldPath: 'organisationalUnitId',
        op: '==',
        value: organisationalUnitId,
      },
    ],
    limit: 200,
    orderBy: [{ fieldPath: 'effectiveFrom', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toParticipationDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(participationRowFromDoc);
}

export async function listActiveUnitIdsForPersonTwigga(
  ctx: Ctx,
  personId: string,
): Promise<string[]> {
  const rows = await twiggaQueryDocuments(participationsPath(ctx.churchId), {
    filters: [
      { fieldPath: 'personId', op: '==', value: personId },
      { fieldPath: 'status', op: '==', value: 'active' },
    ],
    limit: 500,
  });
  const ids: string[] = [];
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    if (row.fields.deletedAt) continue;
    if (String(row.fields.personId) !== personId) continue;
    if (String(row.fields.status) !== 'active') continue;
    ids.push(String(row.fields.organisationalUnitId));
  }
  return ids;
}

export async function insertParticipationTwigga(
  ctx: Ctx,
  input: {
    organisationalUnitId: string;
    personId: string;
    roleInUnit?: string;
    effectiveFrom: string;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: ParticipationDoc = {
    id,
    churchId: ctx.churchId,
    organisationalUnitId: input.organisationalUnitId,
    personId: input.personId,
    roleInUnit: input.roleInUnit ?? null,
    effectiveFrom: input.effectiveFrom,
    effectiveTo: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    history: [
      {
        id: newId(),
        fromStatus: null,
        toStatus: 'active',
        changedByUserId: ctx.actor.userAccountId,
        effectiveAt: now,
      },
    ],
  };
  await twiggaSetDocument(participationsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function endParticipationTwigga(
  ctx: Ctx,
  participationId: string,
  effectiveTo: string,
): Promise<void> {
  const current = await getParticipationTwigga(ctx, participationId);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(participationsPath(ctx.churchId), participationId, {
    ...current,
    status: 'ended',
    effectiveTo,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
    history: [
      ...current.history,
      {
        id: newId(),
        fromStatus: 'active',
        toStatus: 'ended',
        changedByUserId: ctx.actor.userAccountId,
        effectiveAt: now,
      },
    ],
  });
}

export async function insertParticipationRequestTwigga(
  ctx: Ctx,
  organisationalUnitId: string,
  personId: string,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: ParticipationRequestDoc = {
    id,
    churchId: ctx.churchId,
    organisationalUnitId,
    personId,
    status: 'pending',
    decidedByUserId: null,
    decidedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(requestsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function getParticipationRequestTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(requestsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toRequestDoc(fields);
}

export async function listParticipationRequestsTwigga(
  ctx: Ctx,
  options: { status: string; organisationalUnitId?: string; limit: number },
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [
    { fieldPath: 'status', op: '==', value: options.status },
  ];
  if (options.organisationalUnitId) {
    filters.push({
      fieldPath: 'organisationalUnitId',
      op: '==',
      value: options.organisationalUnitId,
    });
  }
  const rows = await twiggaQueryDocuments(requestsPath(ctx.churchId), {
    filters,
    limit: options.limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toRequestDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(requestRowFromDoc);
}

export async function listParticipationRequestsForPersonTwigga(
  ctx: Ctx,
  personId: string,
  options: { status?: string; limit: number },
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [
    { fieldPath: 'personId', op: '==', value: personId },
  ];
  if (options.status) {
    filters.push({ fieldPath: 'status', op: '==', value: options.status });
  }
  const rows = await twiggaQueryDocuments(requestsPath(ctx.churchId), {
    filters,
    limit: options.limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toRequestDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(requestRowFromDoc);
}

export async function decideParticipationRequestTwigga(
  ctx: Ctx,
  requestId: string,
  decision: 'approved' | 'rejected',
): Promise<void> {
  const current = await getParticipationRequestTwigga(ctx, requestId);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(requestsPath(ctx.churchId), requestId, {
    ...current,
    status: decision,
    decidedByUserId: ctx.actor.userAccountId,
    decidedAt: now,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
}
