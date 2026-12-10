import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import type {
  MembershipApplicationStatus,
  MembershipDecisionOutcome,
  MembershipStatus,
  MembershipType,
} from './constants';
import * as membershipTwigga from './repository-twigga';

/** Assign a display code if the membership does not already have one. */
export async function ensureMembershipMemberCode(
  db: Db,
  ctx: Ctx,
  membershipId: string,
): Promise<string | null> {
  
    return membershipTwigga.ensureMembershipMemberCodeTwigga(ctx, membershipId);
}

export async function listMembershipsForChurch(
  db: Db,
  ctx: Ctx,
  options: { status?: MembershipStatus; q?: string; limit: number; cursor?: string },
) {
  
    return membershipTwigga.listMembershipsForChurchTwigga(ctx, options);
}

export async function insertMembership(
  db: Db,
  ctx: Ctx,
  input: {
    personId: string;
    membershipType: MembershipType;
    status: MembershipStatus;
    householdId?: string;
    effectiveFrom?: string;
  },
) {
  
    return membershipTwigga.insertMembershipTwigga(ctx, input);
}

export async function getMembershipForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
) {
  
    return membershipTwigga.getMembershipForPersonTwigga(ctx, personId);
}

export async function createVisitorMembership(
  db: Db,
  ctx: Ctx,
  personId: string,
  options?: { membershipType?: MembershipType; householdId?: string },
) {
  
    return membershipTwigga.createVisitorMembershipTwigga(ctx, personId, options);
}

export async function updateMembershipStatus(
  db: Db,
  ctx: Ctx,
  membershipId: string,
  toStatus: MembershipStatus,
  reason?: string,
) {
  
    return membershipTwigga.updateMembershipStatusTwigga(
      ctx,
      membershipId,
      toStatus,
      reason,
    );
}

export async function getMembershipById(db: Db, ctx: Ctx, membershipId: string) {
  
    return membershipTwigga.getMembershipByIdTwigga(ctx, membershipId);
}

export async function listMembershipStatusHistory(
  db: Db,
  ctx: Ctx,
  membershipId: string,
) {
  
    return membershipTwigga.listMembershipStatusHistoryTwigga(ctx, membershipId);
}

export async function insertMembershipApplication(
  db: Db,
  ctx: Ctx,
  input: { personId: string; householdId?: string },
) {
  
    return membershipTwigga.insertMembershipApplicationTwigga(ctx, input);
}

export async function listMembershipApplications(
  db: Db,
  ctx: Ctx,
  status: MembershipApplicationStatus,
  limit: number,
) {
  
    return membershipTwigga.listMembershipApplicationsTwigga(ctx, status, limit);
}

export async function getMembershipApplicationById(
  db: Db,
  ctx: Ctx,
  applicationId: string,
) {
  
    return membershipTwigga.getMembershipApplicationByIdTwigga(ctx, applicationId);
}

export async function setMembershipApplicationStatus(
  db: Db,
  ctx: Ctx,
  applicationId: string,
  status: MembershipApplicationStatus,
) {
  
    await membershipTwigga.setMembershipApplicationStatusTwigga(
      ctx,
      applicationId,
      status,
    );
    return;
}

export async function insertMembershipDecision(
  db: Db,
  ctx: Ctx,
  applicationId: string,
  outcome: MembershipDecisionOutcome,
  reason?: string,
) {
  
    return membershipTwigga.insertMembershipDecisionTwigga(
      ctx,
      applicationId,
      outcome,
      reason,
    );
}

/** Activate or create membership for an approved application. */
export async function activateMembershipForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  householdId: string | null | undefined,
  reason?: string,
) {
  
    return membershipTwigga.activateMembershipForPersonTwigga(
      ctx,
      personId,
      householdId,
      reason,
    );
}
