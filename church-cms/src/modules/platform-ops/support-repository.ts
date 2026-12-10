/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './support-repository-twigga';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function nextCaseNumber(db: Db): Promise<string> {
   return (twigga.nextCaseNumberTwigga()) as any;
}

export async function insertSupportCase(
  db: Db,
  input: {
    id: string;
    caseNumber: string;
    title: string;
    description?: string | null;
    priority: string;
    severity: string;
    churchId?: string | null;
    reporterUserId: string;
  },
) {
   return (twigga.insertSupportCaseTwigga(input)) as any;
}

export async function listSupportCases(
  db: Db,
  query: { status?: string; churchId?: string; limit: number },
) {
   return (twigga.listSupportCasesTwigga(query)) as any;
}

export async function getSupportCaseById(db: Db, id: string) {
   return (twigga.getSupportCaseByIdTwigga(id)) as any;
}

export async function updateSupportCase(
  db: Db,
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    status: string;
    priority: string;
    severity: string;
    assignedOperatorUserId: string | null;
    churchId: string | null;
    resolvedAt: Date | null;
    updatedBy: string;
  }>,
) {
   return (twigga.updateSupportCaseTwigga(id, patch)) as any;
}

export async function insertSupportSession(
  db: Db,
  input: {
    id: string;
    caseId?: string | null;
    churchId: string;
    operatorUserId: string;
    purpose: string;
    accessLevel: string;
    expiresAt: Date;
    approvedByUserId?: string | null;
  },
) {
   return (twigga.insertSupportSessionTwigga(input)) as any;
}

export async function listSupportSessions(
  db: Db,
  query: { status?: string; churchId?: string; limit: number },
) {
   return (twigga.listSupportSessionsTwigga(query)) as any;
}

export async function getSupportSessionById(db: Db, id: string) {
   return (twigga.getSupportSessionByIdTwigga(id)) as any;
}

export async function revokeSupportSession(
  db: Db,
  id: string,
  reason: string,
  actorUserId: string,
) {
   return (twigga.revokeSupportSessionTwigga(id, reason, actorUserId)) as any;
}

export async function expireDueSupportSessions(db: Db) {
   return (twigga.expireDueSupportSessionsTwigga()) as any;
}

/** Active, non-expired support session for an operator in a church. */
export async function findActiveSupportSession(
  db: Db,
  operatorUserId: string,
  churchId: string,
) {
   return (twigga.findActiveSupportSessionTwigga(operatorUserId, churchId)) as any;
}

export async function listActiveBreakGlassPermissions(
  db: Db,
  operatorUserId: string,
): Promise<string[]> {
   return (twigga.listActiveBreakGlassPermissionsTwigga(operatorUserId)) as any;
}

export async function insertBreakGlassGrant(
  db: Db,
  input: {
    id: string;
    operatorUserId: string;
    reason: string;
    permissions: string[];
    expiresAt: Date;
    approvedByUserId: string;
  },
) {
   return (twigga.insertBreakGlassGrantTwigga(input)) as any;
}

export async function listBreakGlassGrants(db: Db, limit: number) {
   return (twigga.listBreakGlassGrantsTwigga(limit)) as any;
}

export async function getBreakGlassById(db: Db, id: string) {
   return (twigga.getBreakGlassByIdTwigga(id)) as any;
}

export async function revokeBreakGlass(
  db: Db,
  id: string,
  reason: string,
  actorUserId: string,
) {
   return (twigga.revokeBreakGlassTwigga(id, reason, actorUserId)) as any;
}

export async function insertAccessReview(
  db: Db,
  input: {
    id: string;
    title: string;
    scope: string;
    dueAt?: Date | null;
    reviewerUserId: string;
    snapshot: Record<string, unknown>;
  },
) {
   return (twigga.insertAccessReviewTwigga(input)) as any;
}

export async function listAccessReviews(db: Db, limit: number) {
   return (twigga.listAccessReviewsTwigga(limit)) as any;
}

export async function getAccessReviewById(db: Db, id: string) {
   return (twigga.getAccessReviewByIdTwigga(id)) as any;
}

export async function completeAccessReview(
  db: Db,
  id: string,
  findingsSummary: string,
  actorUserId: string,
) {
   return (twigga.completeAccessReviewTwigga(id, findingsSummary, actorUserId)) as any;
}

export { newId };
