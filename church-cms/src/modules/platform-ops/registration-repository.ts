/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './registration-repository-twigga';
import type { Db } from '@/platform/db/client';
import type { RegistrationStatus } from './registration-constants';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function findApplicationByIdempotencyKey(
  db: Db,
  key: string,
) {
   return (twigga.findApplicationByIdempotencyKeyTwigga(key)) as any;
}

export async function findApplicationById(db: Db, id: string) {
   return (twigga.findApplicationByIdTwigga(id)) as any;
}

export async function findApplicationByAccessTokenHash(
  db: Db,
  tokenHash: string,
) {
   return (twigga.findApplicationByAccessTokenHashTwigga(tokenHash)) as any;
}

export async function findApplicationByEmailVerifyTokenHash(
  db: Db,
  tokenHash: string,
) {
   return (twigga.findApplicationByEmailVerifyTokenHashTwigga(tokenHash)) as any;
}

export async function insertApplication(
  db: Db,
  input: {
    id: string;
    officialName: string;
    displayName?: string | null;
    website?: string | null;
    country: string;
    location?: string | null;
    address?: string | null;
    denomination?: string | null;
    yearEstablished?: number | null;
    description?: string | null;
    approxSize?: string | null;
    branchCount?: number | null;
    representativeName: string;
    representativeRole?: string | null;
    email: string;
    phoneE164?: string | null;
    preferredContact?: string | null;
    emailVerifyTokenHash: string;
    emailVerifyExpiresAt: Date;
    applicantAccessTokenHash: string;
    idempotencyKey?: string | null;
  },
) {
   return (twigga.insertApplicationTwigga(input)) as any;
}

export async function insertRegistrationEvent(
  db: Db,
  input: {
    applicationId: string;
    eventType: string;
    actorUserId?: string | null;
    note?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
   return (twigga.insertRegistrationEventTwigga(input)) as any;
}

export async function listRegistrationEvents(db: Db, applicationId: string) {
   return (twigga.listRegistrationEventsTwigga(applicationId)) as any;
}

export async function updateApplication(
  db: Db,
  id: string,
  patch: Partial<{
    status: RegistrationStatus;
    emailVerifiedAt: Date | null;
    emailVerifyTokenHash: string | null;
    emailVerifyExpiresAt: Date | null;
    assignedReviewerUserId: string | null;
    assignedAt: Date | null;
    decisionNote: string | null;
    decidedByUserId: string | null;
    decidedAt: Date | null;
    resultingChurchId: string | null;
    metadata: Record<string, unknown>;
    updatedBy: string | null;
  }>,
) {
   return (twigga.updateApplicationTwigga(id, patch)) as any;
}

export async function listApplications(
  db: Db,
  query: { status?: RegistrationStatus; limit: number },
) {
   return (twigga.listApplicationsTwigga(query)) as any;
}

/** Applications waiting for operator KYC / decision. */
export async function listApplicationsNeedingReview(db: Db, limit = 20) {
   return (twigga.listApplicationsNeedingReviewTwigga(limit)) as any;
}

export async function countApplicationsByStatuses(
  db: Db,
  statuses: RegistrationStatus[],
) {
   return (twigga.countApplicationsByStatusesTwigga(statuses)) as any;
}

export async function countFailedProvisioning(db: Db) {
   return (twigga.countFailedProvisioningTwigga()) as any;
}

export async function listFailedProvisioning(db: Db, limit = 10) {
   return (twigga.listFailedProvisioningTwigga(limit)) as any;
}

export async function insertProvisioningRequest(
  db: Db,
  input: {
    id: string;
    applicationId: string;
    idempotencyKey: string;
    status: string;
    metadata?: Record<string, unknown>;
    createdBy?: string | null;
  },
) {
   return (twigga.insertProvisioningRequestTwigga(input)) as any;
}

export async function findProvisioningByIdempotencyKey(
  db: Db,
  key: string,
) {
   return (twigga.findProvisioningByIdempotencyKeyTwigga(key)) as any;
}

export async function findProvisioningById(db: Db, id: string) {
   return (twigga.findProvisioningByIdTwigga(id)) as any;
}

export async function findProvisioningByApplicationId(
  db: Db,
  applicationId: string,
) {
   return (twigga.findProvisioningByApplicationIdTwigga(applicationId)) as any;
}

export async function findProvisioningByInviteTokenHash(
  db: Db,
  tokenHash: string,
) {
   return (twigga.findProvisioningByInviteTokenHashTwigga(tokenHash)) as any;
}

export async function updateProvisioning(
  db: Db,
  id: string,
  patch: Partial<{
    status: string;
    churchId: string | null;
    adminUserAccountId: string | null;
    adminInviteTokenHash: string | null;
    adminInviteExpiresAt: Date | null;
    adminInviteReissuedAt: Date;
    errorMessage: string | null;
    attemptCount: number;
    startedAt: Date | null;
    completedAt: Date | null;
    metadata: Record<string, unknown>;
    updatedBy: string | null;
  }>,
) {
   return (twigga.updateProvisioningTwigga(id, patch)) as any;
}

export async function claimQueuedProvisioning(db: Db, id: string) {
   return (twigga.claimQueuedProvisioningTwigga(id)) as any;
}

export async function claimFailedProvisioningForRetry(db: Db, id: string) {
   return (twigga.claimFailedProvisioningForRetryTwigga(id)) as any;
}

export async function updateChurchLifecycle(
  db: Db,
  churchId: string,
  lifecycleStatus: string,
  actorUserId: string,
) {
   return (twigga.updateChurchLifecycleTwigga(churchId, lifecycleStatus, actorUserId)) as any;
}

export async function getChurchLifecycle(db: Db, churchId: string) {
   return (twigga.getChurchLifecycleTwigga(churchId)) as any;
}
