import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
import { getMyMembership } from '@/modules/membership';
import { getPersonInChurch } from '@/modules/people/repository';
import { getUnitById } from '@/modules/organisation/repository';
import { createExpense } from '@/modules/governance/service';
import { getRequestCatalogue, getShortcutCatalogue } from './catalogue';
import {
  isAppointmentLike,
  type ServiceStatus,
  type ServiceType,
} from './constants';
import { buildServiceRequestIcs, googleCalendarUrl } from './ics';
import { toServiceRequestResponse } from './mappers';
import { notifyServiceSms } from './notify';
import {
  assertCanActOnFinanceAid,
  assertCanDecideType,
  assertCanReadStaffInbox,
  assertMemberPerson,
  assertNotSelfDecide,
} from './policies';
import * as repo from './repository';
import type {
  CreateServiceRequestBody,
  DepartmentDecideBody,
  ListServiceRequestsQuery,
  OfferSlotsBody,
  PickSlotBody,
} from './schemas';
import * as churchRepo from '@/modules/churches/repository';

async function assertActiveMember(ctx: Ctx, _personId: string): Promise<void> {
  try {
    const mine = await getMyMembership(ctx);
    if (!mine || mine.status !== 'active') {
      throw forbidden('Active membership is required to use member services.');
    }
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err) throw err;
    throw forbidden('Active membership is required to use member services.');
  }
}

function initialStatus(type: ServiceType): ServiceStatus {
  if (type === 'financial_aid') return 'pending_department';
  return 'pending';
}

export async function getMemberServicesHub(ctx: Ctx) {
  const personId = assertMemberPerson(ctx);
  await assertActiveMember(ctx, personId);
  const db = getDb();
  const [pastors, myRequests, units] = await Promise.all([
    repo.listBookablePastors(db, ctx),
    repo.listMyRequests(db, ctx, personId, 50),
    repo.listActiveUnits(db, ctx),
  ]);

  return {
    catalogue: {
      requests: getRequestCatalogue(),
      shortcuts: getShortcutCatalogue(),
    },
    pastors,
    units,
    myRequests: myRequests.map(toServiceRequestResponse),
  };
}

export async function createServiceRequest(
  ctx: Ctx,
  body: CreateServiceRequestBody,
) {
  const personId = assertMemberPerson(ctx);
  await assertActiveMember(ctx, personId);
  const db = getDb();

  let assigneeUserId: string | null = null;
  if (body.assigneePersonId) {
    const person = await getPersonInChurch(db, ctx, body.assigneePersonId);
    if (!person) throw notFound();
    assigneeUserId = await repo.findUserIdForPerson(db, ctx, body.assigneePersonId);
    const pastors = await repo.listBookablePastors(db, ctx);
    if (isAppointmentLike(body.serviceType) || body.serviceType === 'counselling') {
      if (!pastors.some((p) => p.personId === body.assigneePersonId)) {
        throw validationFailed([
          {
            field: 'assigneePersonId',
            code: 'invalid',
            message: 'Selected person is not available for booking',
          },
        ]);
      }
    }
  }
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }

  const status = initialStatus(body.serviceType);
  const id = await repo.insertRequest(db, ctx, {
    body,
    requesterPersonId: personId,
    status,
    assigneeUserId,
  });
  await writeAudit(db, ctx, {
    action: 'member_services.request.created',
    entityType: 'member_service_request',
    entityId: id,
    metadata: { serviceType: body.serviceType, status },
  });

  if (assigneeUserId && body.assigneePersonId) {
    void notifyServiceSms({
      ctx,
      personId: body.assigneePersonId,
      templateKey: 'serviceRequestCreatedSms',
      vars: {
        type: body.serviceType.replace(/_/g, ' '),
        requestId: id,
      },
    });
  }

  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  return toServiceRequestResponse(row);
}

export async function listMyServiceRequests(ctx: Ctx, limit = 50) {
  const personId = assertMemberPerson(ctx);
  const rows = await repo.listMyRequests(getDb(), ctx, personId, limit);
  return { data: rows.map(toServiceRequestResponse) };
}

export async function cancelServiceRequest(ctx: Ctx, id: string) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  if (row.requesterPersonId !== personId) throw forbidden();
  const cancellable = new Set([
    'pending',
    'pending_department',
    'offered',
    'scheduled',
    'acknowledged',
    'approved',
    'ready',
    'awaiting_finance',
  ]);
  if (!cancellable.has(row.status)) {
    throw conflict('This request can no longer be cancelled.');
  }
  await repo.updateRequest(db, ctx, id, { status: 'cancelled' });
  await writeAudit(db, ctx, {
    action: 'member_services.request.cancelled',
    entityType: 'member_service_request',
    entityId: id,
  });
  const updated = await repo.getRequest(db, ctx, id);
  return toServiceRequestResponse(updated!);
}

export async function pickServiceSlot(
  ctx: Ctx,
  id: string,
  body: PickSlotBody,
) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  if (row.requesterPersonId !== personId) throw forbidden();
  if (row.status !== 'offered') {
    throw conflict('Slots can only be picked when the request is offered.');
  }
  const slots = (Array.isArray(row.offeredSlots) ? row.offeredSlots : []) as repo.OfferedSlot[];
  const slot = slots.find((s) => s.id === body.slotId);
  if (!slot) {
    throw validationFailed([
      { field: 'slotId', code: 'invalid', message: 'Unknown slot' },
    ]);
  }
  await repo.updateRequest(db, ctx, id, {
    status: 'scheduled',
    selectedSlotId: slot.id,
    scheduledStartsAt: new Date(slot.startsAt),
    scheduledEndsAt: slot.endsAt ? new Date(slot.endsAt) : null,
  });
  await writeAudit(db, ctx, {
    action: 'member_services.request.scheduled',
    entityType: 'member_service_request',
    entityId: id,
  });
  if (row.assigneePersonId) {
    void notifyServiceSms({
      ctx,
      personId: row.assigneePersonId,
      templateKey: 'serviceScheduledSms',
      vars: { type: row.serviceType.replace(/_/g, ' '), requestId: id },
    });
  }
  const updated = await repo.getRequest(db, ctx, id);
  return toServiceRequestResponse(updated!);
}

export async function getServiceRequestIcs(ctx: Ctx, id: string) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  if (row.requesterPersonId !== personId) throw forbidden();
  if (row.status !== 'scheduled' || !row.scheduledStartsAt) {
    throw conflict('Calendar file is only available for scheduled appointments.');
  }
  const church = await churchRepo.getChurchById(db, ctx.churchId);
  const ics = buildServiceRequestIcs(row, church?.name ?? 'Church');
  const gcal = googleCalendarUrl(
    row,
    `${row.serviceType.replace(/_/g, ' ')} — ${church?.name ?? 'Church'}`,
  );
  return {
    filename: `service-${id.slice(0, 8)}.ics`,
    contentType: 'text/calendar; charset=utf-8',
    body: ics,
    googleCalendarUrl: gcal,
  };
}

export async function listStaffServiceRequests(
  ctx: Ctx,
  query: ListServiceRequestsQuery & { mineOnly?: boolean },
) {
  assertCanReadStaffInbox(ctx);
  const rows = await repo.listStaffRequests(getDb(), ctx, {
    status: query.status,
    type: query.type,
    limit: query.limit,
    assigneeUserId: query.mineOnly ? ctx.actor.userAccountId : undefined,
  });
  return { data: rows.map(toServiceRequestResponse) };
}

export async function offerServiceSlots(
  ctx: Ctx,
  id: string,
  body: OfferSlotsBody,
) {
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  assertCanDecideType(ctx, row.serviceType as ServiceType);
  assertNotSelfDecide(ctx, row.requesterUserId);
  if (row.status !== 'pending') {
    throw conflict('Only pending requests can receive slot offers.');
  }
  if (!isAppointmentLike(row.serviceType as ServiceType)) {
    throw conflict('This service type does not use time slots.');
  }
  if (
    row.assigneeUserId &&
    row.assigneeUserId !== ctx.actor.userAccountId &&
    !ctx.permissions.has('memberships:approve')
  ) {
    // allow pastoral oversight with memberships:approve; otherwise must be assignee
    throw forbidden('Only the assigned pastor can offer slots.');
  }
  const slots = body.slots.map((s, i) => ({
    id: `slot_${i + 1}_${crypto.randomUUID().slice(0, 8)}`,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
  }));
  await repo.updateRequest(db, ctx, id, {
    status: 'offered',
    offeredSlots: slots,
    reviewerNote: body.note ?? null,
    reviewedByUserId: ctx.actor.userAccountId,
    reviewedAt: new Date(),
  });
  await writeAudit(db, ctx, {
    action: 'member_services.request.offered',
    entityType: 'member_service_request',
    entityId: id,
    metadata: { slotCount: slots.length },
  });
  void notifyServiceSms({
    ctx,
    personId: row.requesterPersonId,
    templateKey: 'serviceSlotsOfferedSms',
    vars: { type: row.serviceType.replace(/_/g, ' '), requestId: id },
  });
  const updated = await repo.getRequest(db, ctx, id);
  return toServiceRequestResponse(updated!);
}

async function simpleTransition(
  ctx: Ctx,
  id: string,
  next: ServiceStatus,
  action: string,
  note?: string,
) {
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  assertCanDecideType(ctx, row.serviceType as ServiceType);
  assertNotSelfDecide(ctx, row.requesterUserId);
  await repo.updateRequest(db, ctx, id, {
    status: next,
    reviewerNote: note ?? row.reviewerNote,
    reviewedByUserId: ctx.actor.userAccountId,
    reviewedAt: new Date(),
  });
  await writeAudit(db, ctx, {
    action,
    entityType: 'member_service_request',
    entityId: id,
    metadata: { status: next },
  });
  void notifyServiceSms({
    ctx,
    personId: row.requesterPersonId,
    templateKey: 'serviceDecisionSms',
    vars: {
      type: row.serviceType.replace(/_/g, ' '),
      status: next,
      requestId: id,
    },
  });
  const updated = await repo.getRequest(db, ctx, id);
  return toServiceRequestResponse(updated!);
}

export async function declineServiceRequest(
  ctx: Ctx,
  id: string,
  note?: string,
) {
  return simpleTransition(
    ctx,
    id,
    'declined',
    'member_services.request.declined',
    note,
  );
}

export async function acknowledgeServiceRequest(ctx: Ctx, id: string, note?: string) {
  return simpleTransition(
    ctx,
    id,
    'acknowledged',
    'member_services.request.acknowledged',
    note,
  );
}

export async function completeServiceRequest(ctx: Ctx, id: string, note?: string) {
  return simpleTransition(
    ctx,
    id,
    'completed',
    'member_services.request.completed',
    note,
  );
}

export async function approveServiceRequest(ctx: Ctx, id: string, note?: string) {
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  const type = row.serviceType as ServiceType;
  assertCanDecideType(ctx, type);
  assertNotSelfDecide(ctx, row.requesterUserId);
  const next: ServiceStatus =
    type === 'testimony'
      ? 'approved'
      : isLetter(type)
        ? 'ready'
        : 'approved';
  return simpleTransition(
    ctx,
    id,
    next,
    'member_services.request.approved',
    note,
  );
}

function isLetter(type: ServiceType): boolean {
  return (
    type === 'membership_transfer_letter' || type === 'introduction_letter'
  );
}

export async function markPresented(ctx: Ctx, id: string, note?: string) {
  return simpleTransition(
    ctx,
    id,
    'presented',
    'member_services.request.presented',
    note,
  );
}

export async function markLetterReady(ctx: Ctx, id: string, note?: string) {
  return simpleTransition(
    ctx,
    id,
    'ready',
    'member_services.request.ready',
    note,
  );
}

export async function departmentDecideAid(
  ctx: Ctx,
  id: string,
  body: DepartmentDecideBody,
) {
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  if (row.serviceType !== 'financial_aid') {
    throw conflict('Only financial aid uses department decide.');
  }
  assertCanDecideType(ctx, 'financial_aid');
  assertNotSelfDecide(ctx, row.requesterUserId);
  if (row.status !== 'pending_department') {
    throw conflict('Aid is not awaiting department decision.');
  }
  const next: ServiceStatus =
    body.action === 'approve' ? 'awaiting_finance' : 'declined';
  await repo.updateRequest(db, ctx, id, {
    status: next,
    reviewerNote: body.note ?? null,
    departmentDecidedByUserId: ctx.actor.userAccountId,
    departmentDecidedAt: new Date(),
    reviewedByUserId: ctx.actor.userAccountId,
    reviewedAt: new Date(),
  });
  await writeAudit(db, ctx, {
    action: `member_services.aid.department_${body.action}`,
    entityType: 'member_service_request',
    entityId: id,
  });
  void notifyServiceSms({
    ctx,
    personId: row.requesterPersonId,
    templateKey:
      body.action === 'approve'
        ? 'serviceAidAwaitingFinanceSms'
        : 'serviceDecisionSms',
    vars: {
      type: 'financial aid',
      status: next,
      requestId: id,
    },
  });
  const updated = await repo.getRequest(db, ctx, id);
  return toServiceRequestResponse(updated!);
}

export async function listFinanceAidQueue(ctx: Ctx, limit = 50) {
  assertCanActOnFinanceAid(ctx);
  const rows = await repo.listStaffRequests(getDb(), ctx, {
    limit,
    awaitingFinanceOnly: true,
  });
  return { data: rows.map(toServiceRequestResponse) };
}

export async function startAidExpense(ctx: Ctx, id: string) {
  assertCanActOnFinanceAid(ctx);
  const db = getDb();
  const row = await repo.getRequest(db, ctx, id);
  if (!row) throw notFound();
  if (row.serviceType !== 'financial_aid' || row.status !== 'awaiting_finance') {
    throw conflict('Aid must be awaiting finance.');
  }
  if (row.linkedExpenseId) {
    throw conflict('An expense is already linked to this aid request.');
  }
  if (!row.amountMinor) {
    throw validationFailed([
      { field: 'amountMinor', code: 'required', message: 'Amount missing' },
    ]);
  }
  const today = new Date().toISOString().slice(0, 10);
  const expense = await createExpense(ctx, {
    amountMinor: row.amountMinor,
    currency: (row.currency as 'TZS' | 'USD') || 'TZS',
    expenseDate: today,
    purpose: `Financial aid: ${row.aidKind ?? 'other'} — ${row.memberNote ?? row.body ?? id}`,
    organisationalUnitId: row.organisationalUnitId ?? undefined,
  });
  await repo.updateRequest(db, ctx, id, {
    linkedExpenseId: expense.id,
  });
  await writeAudit(db, ctx, {
    action: 'member_services.aid.expense_started',
    entityType: 'member_service_request',
    entityId: id,
    metadata: { expenseId: expense.id },
  });
  const updated = await repo.getRequest(db, ctx, id);
  return {
    request: toServiceRequestResponse(updated!),
    expense,
  };
}

export async function completeAidAfterExpense(ctx: Ctx, id: string) {
  assertCanActOnFinanceAid(ctx);
  return simpleTransition(
    ctx,
    id,
    'completed',
    'member_services.aid.completed',
  );
}

export async function getCareQueueCounts(ctx: Ctx) {
  assertCanReadStaffInbox(ctx);
  const db = getDb();
  const [pending, offered, awaitingFinance, testimonyPending] =
    await Promise.all([
      repo.countByStatus(db, ctx, 'pending'),
      repo.countByStatus(db, ctx, 'offered'),
      repo.countByStatus(db, ctx, 'awaiting_finance', 'financial_aid'),
      repo.countByStatus(db, ctx, 'pending', 'testimony'),
    ]);
  return {
    pending,
    offered,
    awaitingFinance,
    testimonyPending,
    pendingDepartment: await repo.countByStatus(db, ctx, 'pending_department'),
  };
}
