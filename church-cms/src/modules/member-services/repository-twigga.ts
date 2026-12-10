import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { listUnitsTwigga } from '@/modules/organisation/units-twigga';
import type { ServiceStatus, ServiceType } from './constants';
import type { CreateServiceRequestBody } from './schemas';

export type OfferedSlot = {
  id: string;
  startsAt: string;
  endsAt?: string;
};

const COLLECTION = 'member_service_requests';

export type ServiceRequestDoc = {
  id: string;
  churchId: string;
  serviceType: string;
  status: string;
  requesterPersonId: string;
  requesterUserId: string;
  assigneePersonId: string | null;
  assigneeUserId: string | null;
  organisationalUnitId: string | null;
  title: string | null;
  body: string | null;
  memberNote: string | null;
  preferredTiming: string | null;
  visitKind: string | null;
  letterPurpose: string | null;
  aidKind: string | null;
  amountMinor: number | null;
  currency: string | null;
  offeredSlots: OfferedSlot[];
  selectedSlotId: string | null;
  scheduledStartsAt: string | null;
  scheduledEndsAt: string | null;
  linkedExpenseId: string | null;
  reviewerNote: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  departmentDecidedByUserId: string | null;
  departmentDecidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function toServiceRequestDoc(
  fields: Record<string, unknown>,
): ServiceRequestDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    serviceType: String(fields.serviceType),
    status: String(fields.status),
    requesterPersonId: String(fields.requesterPersonId),
    requesterUserId: String(fields.requesterUserId),
    assigneePersonId: asString(fields.assigneePersonId),
    assigneeUserId: asString(fields.assigneeUserId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    title: asString(fields.title),
    body: asString(fields.body),
    memberNote: asString(fields.memberNote),
    preferredTiming: asString(fields.preferredTiming),
    visitKind: asString(fields.visitKind),
    letterPurpose: asString(fields.letterPurpose),
    aidKind: asString(fields.aidKind),
    amountMinor: asNum(fields.amountMinor),
    currency: asString(fields.currency),
    offeredSlots: Array.isArray(fields.offeredSlots)
      ? (fields.offeredSlots as OfferedSlot[])
      : [],
    selectedSlotId: asString(fields.selectedSlotId),
    scheduledStartsAt: asString(fields.scheduledStartsAt),
    scheduledEndsAt: asString(fields.scheduledEndsAt),
    linkedExpenseId: asString(fields.linkedExpenseId),
    reviewerNote: asString(fields.reviewerNote),
    reviewedByUserId: asString(fields.reviewedByUserId),
    reviewedAt: asString(fields.reviewedAt),
    departmentDecidedByUserId: asString(fields.departmentDecidedByUserId),
    departmentDecidedAt: asString(fields.departmentDecidedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function serviceRequestRowFromDoc(doc: ServiceRequestDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    serviceType: doc.serviceType,
    status: doc.status,
    requesterPersonId: doc.requesterPersonId,
    requesterUserId: doc.requesterUserId,
    assigneePersonId: doc.assigneePersonId,
    assigneeUserId: doc.assigneeUserId,
    organisationalUnitId: doc.organisationalUnitId,
    title: doc.title,
    body: doc.body,
    memberNote: doc.memberNote,
    preferredTiming: doc.preferredTiming,
    visitKind: doc.visitKind,
    letterPurpose: doc.letterPurpose,
    aidKind: doc.aidKind,
    amountMinor: doc.amountMinor,
    currency: doc.currency,
    offeredSlots: doc.offeredSlots,
    selectedSlotId: doc.selectedSlotId,
    scheduledStartsAt: doc.scheduledStartsAt
      ? new Date(doc.scheduledStartsAt)
      : null,
    scheduledEndsAt: doc.scheduledEndsAt
      ? new Date(doc.scheduledEndsAt)
      : null,
    linkedExpenseId: doc.linkedExpenseId,
    reviewerNote: doc.reviewerNote,
    reviewedByUserId: doc.reviewedByUserId,
    reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt) : null,
    departmentDecidedByUserId: doc.departmentDecidedByUserId,
    departmentDecidedAt: doc.departmentDecidedAt
      ? new Date(doc.departmentDecidedAt)
      : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function getRequestTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toServiceRequestDoc(fields);
}

export async function insertRequestTwigga(
  ctx: Ctx,
  input: {
    body: CreateServiceRequestBody;
    requesterPersonId: string;
    status: ServiceStatus;
    assigneeUserId?: string | null;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: ServiceRequestDoc = {
    id,
    churchId: ctx.churchId,
    serviceType: input.body.serviceType,
    status: input.status,
    requesterPersonId: input.requesterPersonId,
    requesterUserId: ctx.actor.userAccountId,
    assigneePersonId: input.body.assigneePersonId ?? null,
    assigneeUserId: input.assigneeUserId ?? null,
    organisationalUnitId: input.body.organisationalUnitId ?? null,
    title: input.body.title ?? null,
    body: input.body.body ?? null,
    memberNote: input.body.memberNote ?? input.body.body ?? null,
    preferredTiming: input.body.preferredTiming ?? null,
    visitKind: input.body.visitKind ?? null,
    letterPurpose: input.body.letterPurpose ?? null,
    aidKind: input.body.aidKind ?? null,
    amountMinor: input.body.amountMinor ?? null,
    currency: input.body.currency ?? 'TZS',
    offeredSlots: [],
    selectedSlotId: null,
    scheduledStartsAt: null,
    scheduledEndsAt: null,
    linkedExpenseId: null,
    reviewerNote: null,
    reviewedByUserId: null,
    reviewedAt: null,
    departmentDecidedByUserId: null,
    departmentDecidedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), id, { ...doc });
  return id;
}

export async function listMyRequestsTwigga(
  ctx: Ctx,
  requesterPersonId: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [
      { fieldPath: 'requesterPersonId', op: '==', value: requesterPersonId },
    ],
    limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toServiceRequestDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(serviceRequestRowFromDoc);
}

export async function listStaffRequestsTwigga(
  ctx: Ctx,
  query: {
    status?: ServiceStatus;
    type?: ServiceType;
    limit: number;
    assigneeUserId?: string;
    awaitingFinanceOnly?: boolean;
  },
) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.awaitingFinanceOnly) {
    filters.push({ fieldPath: 'status', op: '==', value: 'awaiting_finance' });
    filters.push({
      fieldPath: 'serviceType',
      op: '==',
      value: 'financial_aid',
    });
  } else {
    if (query.status) {
      filters.push({ fieldPath: 'status', op: '==', value: query.status });
    }
    if (query.type) {
      filters.push({ fieldPath: 'serviceType', op: '==', value: query.type });
    }
    if (query.assigneeUserId) {
      filters.push({
        fieldPath: 'assigneeUserId',
        op: '==',
        value: query.assigneeUserId,
      });
    }
  }
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toServiceRequestDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(serviceRequestRowFromDoc);
}

export async function updateRequestTwigga(
  ctx: Ctx,
  id: string,
  patch: Partial<{
    status: ServiceStatus;
    offeredSlots: OfferedSlot[];
    selectedSlotId: string | null;
    scheduledStartsAt: Date | null;
    scheduledEndsAt: Date | null;
    reviewerNote: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    departmentDecidedByUserId: string | null;
    departmentDecidedAt: Date | null;
    linkedExpenseId: string | null;
    deletedAt: Date | null;
  }>,
): Promise<void> {
  const current = await getRequestTwigga(ctx, id);
  if (!current) return;
  const next: ServiceRequestDoc = {
    ...current,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  };
  if (patch.status !== undefined) next.status = patch.status;
  if (patch.offeredSlots !== undefined) next.offeredSlots = patch.offeredSlots;
  if (patch.selectedSlotId !== undefined) {
    next.selectedSlotId = patch.selectedSlotId;
  }
  if (patch.scheduledStartsAt !== undefined) {
    next.scheduledStartsAt = patch.scheduledStartsAt
      ? patch.scheduledStartsAt.toISOString()
      : null;
  }
  if (patch.scheduledEndsAt !== undefined) {
    next.scheduledEndsAt = patch.scheduledEndsAt
      ? patch.scheduledEndsAt.toISOString()
      : null;
  }
  if (patch.reviewerNote !== undefined) next.reviewerNote = patch.reviewerNote;
  if (patch.reviewedByUserId !== undefined) {
    next.reviewedByUserId = patch.reviewedByUserId;
  }
  if (patch.reviewedAt !== undefined) {
    next.reviewedAt = patch.reviewedAt ? patch.reviewedAt.toISOString() : null;
  }
  if (patch.departmentDecidedByUserId !== undefined) {
    next.departmentDecidedByUserId = patch.departmentDecidedByUserId;
  }
  if (patch.departmentDecidedAt !== undefined) {
    next.departmentDecidedAt = patch.departmentDecidedAt
      ? patch.departmentDecidedAt.toISOString()
      : null;
  }
  if (patch.linkedExpenseId !== undefined) {
    next.linkedExpenseId = patch.linkedExpenseId;
  }
  if (patch.deletedAt !== undefined) {
    next.deletedAt = patch.deletedAt ? patch.deletedAt.toISOString() : null;
  }
  await twiggaSetDocument(path(ctx.churchId), id, { ...next });
}

export async function listActiveUnitsTwigga(ctx: Ctx) {
  const rows = await listUnitsTwigga(ctx, {
    status: 'active',
    limit: 100,
  });
  return rows.map((r) => ({ id: r.id, name: r.name }));
}

export async function countByStatusTwigga(
  ctx: Ctx,
  status: ServiceStatus,
  serviceType?: ServiceType,
): Promise<number> {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [
    { fieldPath: 'status', op: '==', value: status },
  ];
  if (serviceType) {
    filters.push({ fieldPath: 'serviceType', op: '==', value: serviceType });
  }
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters,
    limit: 500,
  });
  let total = 0;
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    if (!row.fields.deletedAt) total += 1;
  }
  return total;
}
