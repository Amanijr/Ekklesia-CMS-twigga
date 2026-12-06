import type { OfferedSlot, ServiceRequestRow } from './repository';

export function toServiceRequestResponse(row: ServiceRequestRow) {
  const slots = (Array.isArray(row.offeredSlots)
    ? row.offeredSlots
    : []) as OfferedSlot[];
  return {
    id: row.id,
    serviceType: row.serviceType,
    status: row.status,
    requesterPersonId: row.requesterPersonId,
    requesterUserId: row.requesterUserId,
    assigneePersonId: row.assigneePersonId,
    assigneeUserId: row.assigneeUserId,
    organisationalUnitId: row.organisationalUnitId,
    title: row.title,
    body: row.body,
    memberNote: row.memberNote,
    preferredTiming: row.preferredTiming,
    visitKind: row.visitKind,
    letterPurpose: row.letterPurpose,
    aidKind: row.aidKind,
    amountMinor: row.amountMinor,
    currency: row.currency,
    offeredSlots: slots,
    selectedSlotId: row.selectedSlotId,
    scheduledStartsAt: row.scheduledStartsAt?.toISOString() ?? null,
    scheduledEndsAt: row.scheduledEndsAt?.toISOString() ?? null,
    linkedExpenseId: row.linkedExpenseId,
    reviewerNote: row.reviewerNote,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    departmentDecidedAt: row.departmentDecidedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type ServiceRequestResponse = ReturnType<typeof toServiceRequestResponse>;
