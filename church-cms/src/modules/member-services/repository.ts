import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { type ServiceStatus, type ServiceType } from './constants';
import type { CreateServiceRequestBody } from './schemas';
import * as twigga from './repository-twigga';

export type OfferedSlot = twigga.OfferedSlot;

export type ServiceRequestRow = ReturnType<typeof twigga.serviceRequestRowFromDoc>;

export async function insertRequest(
  db: Db,
  ctx: Ctx,
  input: {
    body: CreateServiceRequestBody;
    requesterPersonId: string;
    status: ServiceStatus;
    assigneeUserId?: string | null;
  },
): Promise<string> {
  
    return twigga.insertRequestTwigga(ctx, input);
}

export async function getRequest(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<ServiceRequestRow | null> {
  
    const doc = await twigga.getRequestTwigga(ctx, id);
    return doc
      ? (twigga.serviceRequestRowFromDoc(doc) as ServiceRequestRow)
      : null;
}

export async function listMyRequests(
  db: Db,
  ctx: Ctx,
  requesterPersonId: string,
  limit: number,
): Promise<ServiceRequestRow[]> {
  
    return twigga.listMyRequestsTwigga(
      ctx,
      requesterPersonId,
      limit,
    ) as Promise<ServiceRequestRow[]>;
}

export async function listStaffRequests(
  db: Db,
  ctx: Ctx,
  query: {
    status?: ServiceStatus;
    type?: ServiceType;
    limit: number;
    assigneeUserId?: string;
    awaitingFinanceOnly?: boolean;
  },
): Promise<ServiceRequestRow[]> {
  
    return twigga.listStaffRequestsTwigga(
      ctx,
      query,
    ) as Promise<ServiceRequestRow[]>;
}

export async function updateRequest(
  db: Db,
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
  
    await twigga.updateRequestTwigga(ctx, id, patch);
    return;
}

export async function listBookablePastors(
  db: Db,
  ctx: Ctx,
): Promise<
  Array<{
    personId: string;
    userAccountId: string;
    displayName: string;
    roleCodes: string[];
  }>
> {
  
    const { listBookablePastorsTwigga } = await import('./lookups-twigga');
    return listBookablePastorsTwigga(ctx);
}

export async function findUserIdForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
): Promise<string | null> {
  
    const { findUserIdForPersonTwigga } = await import('./lookups-twigga');
    return findUserIdForPersonTwigga(ctx, personId);
}

export async function getPersonContactPhone(
  db: Db,
  personId: string,
  ctx?: Ctx,
): Promise<string | null> {
  
    if (!ctx) return null;
    const { listContactsForPerson } = await import(
      '@/modules/people/repository'
    );
    const contacts = await listContactsForPerson(db, personId, ctx);
    const phones = contacts
      .filter((c) => c.channel === 'phone' && !('deletedAt' in c && c.deletedAt))
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
    return phones[0]?.value ?? null;
}

export async function listActiveUnits(
  db: Db,
  ctx: Ctx,
): Promise<Array<{ id: string; name: string }>> {
  
    return twigga.listActiveUnitsTwigga(ctx);
}

export async function countByStatus(
  db: Db,
  ctx: Ctx,
  status: ServiceStatus,
  serviceType?: ServiceType,
): Promise<number> {
  
    return twigga.countByStatusTwigga(ctx, status, serviceType);
}
