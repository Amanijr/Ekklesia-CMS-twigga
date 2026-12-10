/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './repository-twigga';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import type {
  CreatePartnershipBody,
  ListContributionsQuery,
  ListPartnershipsQuery,
  RecordContributionBody,
} from './schemas';
import type { DueScheduleItem } from './schedule';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function insertPartnership(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreatePartnershipBody,
) {
   return (twigga.insertPartnershipTwigga(ctx, personId, body)) as any;
}

export async function getPartnership(db: Db, ctx: Ctx, id: string) {
   return (twigga.getPartnershipTwigga(ctx, id)) as any;
}

export async function listPartnerships(
  db: Db,
  ctx: Ctx,
  query: ListPartnershipsQuery,
  personId?: string,
) {
   return (twigga.listPartnershipsTwigga(ctx, query, personId)) as any;
}

export async function markPartnershipApproved(
  db: Db,
  ctx: Ctx,
  id: string,
  fundId?: string,
  financeNote?: string,
) {
   return (twigga.markPartnershipApprovedTwigga(ctx, id, fundId, financeNote)) as any;
}

export async function markPartnershipRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason?: string,
) {
   return (twigga.markPartnershipRejectedTwigga(ctx, id, reason)) as any;
}

export async function insertContribution(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  body: RecordContributionBody,
  source: 'member' | 'finance',
) {
   return (twigga.insertContributionTwigga(ctx, partnershipId, body, source)) as any;
}

export async function getContribution(db: Db, ctx: Ctx, id: string) {
   return (twigga.getContributionTwigga(ctx, id)) as any;
}

export async function listContributionsForPartnership(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  query: ListContributionsQuery,
) {
   return (twigga.listContributionsForPartnershipTwigga(ctx, partnershipId, query)) as any;
}

export async function markContributionVerified(
  db: Db,
  ctx: Ctx,
  id: string,
  journalId?: string,
) {
   return (twigga.markContributionVerifiedTwigga(ctx, id, journalId)) as any;
}

export async function linkContributionDueItem(
  db: Db,
  ctx: Ctx,
  contributionId: string,
  dueItemId: string,
) {
   return (twigga.linkContributionDueItemTwigga(ctx, contributionId, dueItemId)) as any;
}

export async function getDueItem(db: Db, ctx: Ctx, id: string) {
   return (twigga.getDueItemTwigga(ctx, id)) as any;
}

export async function sumVerifiedAgainstDueItem(db: Db, dueItemId: string) {
   return (twigga.sumVerifiedAgainstDueItemTwigga(dueItemId)) as any;
}

export async function setDueItemStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'open' | 'partial' | 'paid' | 'waived' | 'cancelled',
) {
   return (twigga.setDueItemStatusTwigga(ctx, id, status)) as any;
}

/** Earliest open/partial due on or before paidOn; else earliest open/partial. */
export async function findAllocatableDueItem(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  paidOn: string,
) {
   return (twigga.findAllocatableDueItemTwigga(ctx, partnershipId, paidOn)) as any;
}

export async function markContributionRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason?: string,
) {
   return (twigga.markContributionRejectedTwigga(ctx, id, reason)) as any;
}

export async function findDuplicateContribution(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  reference: string,
) {
   return (twigga.findDuplicateContributionTwigga(ctx, partnershipId, reference)) as any;
}

export async function listPendingContributions(db: Db, ctx: Ctx, limit: number) {
   return (twigga.listPendingContributionsTwigga(ctx, limit)) as any;
}

/** Active partner count + commitment + verified received for a ministry. */
export async function ministryPartnershipStats(
  db: Db,
  ctx: Ctx,
  organisationalUnitId: string,
) {
   return (twigga.ministryPartnershipStatsTwigga(ctx, organisationalUnitId)) as any;
}

export async function insertDueItemsIdempotent(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  items: DueScheduleItem[],
): Promise<number> {
   return (twigga.insertDueItemsIdempotentTwigga(ctx, partnershipId, items)) as any;
}

export async function listDueItemsForPartnership(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  limit: number,
) {
   return (twigga.listDueItemsForPartnershipTwigga(ctx, partnershipId, limit)) as any;
}

export async function cancelOpenFutureDueItems(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  fromDueOn: string,
) {
   return (twigga.cancelOpenFutureDueItemsTwigga(ctx, partnershipId, fromDueOn)) as any;
}

export async function setPartnershipStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'active' | 'paused' | 'ended',
) {
   return (twigga.setPartnershipStatusTwigga(ctx, id, status)) as any;
}
