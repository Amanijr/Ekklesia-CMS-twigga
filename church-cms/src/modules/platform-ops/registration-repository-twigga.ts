import { newId } from '@/platform/db/ids';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  getPlatformDoc,
  isoPatch,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';
import { twiggaGetDocument, twiggaSetDocument } from '@/platform/twigga/document';
import type { RegistrationStatus } from './registration-constants';

const APPS = 'platform/registration_applications';
const EVENTS = 'platform/registration_events';
const PROVISION = 'platform/provisioning';

function row(fields: Record<string, unknown>, id: string) {
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function findApplicationByIdempotencyKeyTwigga(key: string) {
  const rows = await listPlatformDocs(APPS, 500);
  const match = rows.find(
    (r) => !r.fields.deletedAt && String(r.fields.idempotencyKey) === key,
  );
  return match ? row(match.fields, match.id) : null;
}

export async function findApplicationByIdTwigga(id: string) {
  const fields = await getPlatformDoc(APPS, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function findApplicationByAccessTokenHashTwigga(tokenHash: string) {
  const rows = await listPlatformDocs(APPS, 500);
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.applicantAccessTokenHash) === tokenHash,
  );
  return match ? row(match.fields, match.id) : null;
}

export async function findApplicationByEmailVerifyTokenHashTwigga(
  tokenHash: string,
) {
  const rows = await listPlatformDocs(APPS, 500);
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.emailVerifyTokenHash) === tokenHash,
  );
  return match ? row(match.fields, match.id) : null;
}

export async function insertApplicationTwigga(input: {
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
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(APPS, input.id, {
    id: input.id,
    status: 'submitted',
    officialName: input.officialName,
    displayName: input.displayName ?? null,
    website: input.website ?? null,
    country: input.country,
    location: input.location ?? null,
    address: input.address ?? null,
    denomination: input.denomination ?? null,
    yearEstablished: input.yearEstablished ?? null,
    description: input.description ?? null,
    approxSize: input.approxSize ?? null,
    branchCount: input.branchCount ?? null,
    representativeName: input.representativeName,
    representativeRole: input.representativeRole ?? null,
    email: input.email,
    phoneE164: input.phoneE164 ?? null,
    preferredContact: input.preferredContact ?? 'email',
    emailVerifyTokenHash: input.emailVerifyTokenHash,
    emailVerifyExpiresAt: input.emailVerifyExpiresAt.toISOString(),
    applicantAccessTokenHash: input.applicantAccessTokenHash,
    idempotencyKey: input.idempotencyKey ?? null,
    emailVerifiedAt: null,
    assignedReviewerUserId: null,
    assignedAt: null,
    decisionNote: null,
    decidedByUserId: null,
    decidedAt: null,
    resultingChurchId: null,
    metadata: {},
    createdAt: now,
    updatedAt: now,
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  });
}

export async function insertRegistrationEventTwigga(input: {
  applicationId: string;
  eventType: string;
  actorUserId?: string | null;
  note?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const id = newId();
  await setPlatformDoc(EVENTS, id, {
    id,
    applicationId: input.applicationId,
    eventType: input.eventType,
    actorUserId: input.actorUserId ?? null,
    note: input.note ?? null,
    metadata: input.metadata ?? {},
    createdAt: new Date().toISOString(),
  });
}

export async function listRegistrationEventsTwigga(applicationId: string) {
  const rows = (await listPlatformDocs(EVENTS, 500))
    .filter((r) => String(r.fields.applicationId) === applicationId)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.map((r) => row(r.fields, r.id));
}

export async function updateApplicationTwigga(
  id: string,
  patch: Record<string, unknown>,
) {
  const current = await getPlatformDoc(APPS, id);
  if (!current) return;
  await setPlatformDoc(APPS, id, {
    ...current,
    ...isoPatch(patch),
    updatedAt: new Date().toISOString(),
  });
}

export async function listApplicationsTwigga(query: {
  status?: RegistrationStatus;
  limit: number;
}) {
  let rows = (await listPlatformDocs(APPS, 500)).filter(
    (r) => !r.fields.deletedAt,
  );
  if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  rows.sort((a, b) =>
    String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
  );
  return rows.slice(0, query.limit).map((r) => {
    const full = row(r.fields, r.id);
    return {
      id: full.id,
      status: full.status,
      officialName: full.officialName,
      displayName: full.displayName,
      country: full.country,
      location: full.location,
      email: full.email,
      representativeName: full.representativeName,
      emailVerifiedAt: full.emailVerifiedAt,
      assignedReviewerUserId: full.assignedReviewerUserId,
      decidedAt: full.decidedAt,
      resultingChurchId: full.resultingChurchId,
      createdAt: full.createdAt,
    };
  });
}

export async function listApplicationsNeedingReviewTwigga(limit = 20) {
  const wanted = new Set(['email_verified', 'under_review', 'submitted']);
  const rows = (await listPlatformDocs(APPS, 500))
    .filter(
      (r) => !r.fields.deletedAt && wanted.has(String(r.fields.status)),
    )
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, limit).map((r) => {
    const full = row(r.fields, r.id);
    return {
      id: full.id,
      status: full.status,
      officialName: full.officialName,
      email: full.email,
      representativeName: full.representativeName,
      emailVerifiedAt: full.emailVerifiedAt,
      createdAt: full.createdAt,
    };
  });
}

export async function countApplicationsByStatusesTwigga(
  statuses: RegistrationStatus[],
) {
  if (statuses.length === 0) return 0;
  const wanted = new Set(statuses);
  return (await listPlatformDocs(APPS, 500)).filter(
    (r) => !r.fields.deletedAt && wanted.has(String(r.fields.status) as RegistrationStatus),
  ).length;
}

export async function countFailedProvisioningTwigga() {
  return (await listPlatformDocs(PROVISION, 500)).filter(
    (r) => !r.fields.deletedAt && String(r.fields.status) === 'failed',
  ).length;
}

export async function listFailedProvisioningTwigga(limit = 10) {
  const rows = (await listPlatformDocs(PROVISION, 500))
    .filter((r) => !r.fields.deletedAt && String(r.fields.status) === 'failed')
    .sort((a, b) =>
      String(b.fields.updatedAt).localeCompare(String(a.fields.updatedAt)),
    );
  return rows.slice(0, limit).map((r) => {
    const full = row(r.fields, r.id);
    return {
      id: full.id,
      applicationId: full.applicationId,
      status: full.status,
      errorMessage: full.errorMessage,
      updatedAt: full.updatedAt,
    };
  });
}

export async function insertProvisioningRequestTwigga(input: {
  id: string;
  applicationId: string;
  idempotencyKey: string;
  status: string;
  metadata?: Record<string, unknown>;
  createdBy?: string | null;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(PROVISION, input.id, {
    id: input.id,
    applicationId: input.applicationId,
    idempotencyKey: input.idempotencyKey,
    status: input.status,
    churchId: null,
    adminUserAccountId: null,
    adminInviteTokenHash: null,
    adminInviteExpiresAt: null,
    errorMessage: null,
    attemptCount: 0,
    startedAt: null,
    completedAt: null,
    metadata: input.metadata ?? {},
    createdAt: now,
    updatedAt: now,
    createdBy: input.createdBy ?? null,
    updatedBy: input.createdBy ?? null,
    deletedAt: null,
  });
}

export async function findProvisioningByIdempotencyKeyTwigga(key: string) {
  const rows = await listPlatformDocs(PROVISION, 500);
  const match = rows.find((r) => String(r.fields.idempotencyKey) === key);
  return match ? row(match.fields, match.id) : null;
}

export async function findProvisioningByIdTwigga(id: string) {
  const fields = await getPlatformDoc(PROVISION, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function findProvisioningByApplicationIdTwigga(
  applicationId: string,
) {
  const rows = (await listPlatformDocs(PROVISION, 500))
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.applicationId) === applicationId,
    )
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows[0] ? row(rows[0].fields, rows[0].id) : null;
}

export async function findProvisioningByInviteTokenHashTwigga(
  tokenHash: string,
) {
  const rows = await listPlatformDocs(PROVISION, 500);
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.adminInviteTokenHash) === tokenHash,
  );
  return match ? row(match.fields, match.id) : null;
}

export async function updateProvisioningTwigga(
  id: string,
  patch: Record<string, unknown>,
) {
  const current = await getPlatformDoc(PROVISION, id);
  if (!current) return;
  await setPlatformDoc(PROVISION, id, {
    ...current,
    ...isoPatch(patch),
    updatedAt: new Date().toISOString(),
  });
}

async function claimProvisioning(id: string, fromStatus: string) {
  const current = await getPlatformDoc(PROVISION, id);
  if (!current || String(current.status) !== fromStatus) return null;
  const now = new Date().toISOString();
  await setPlatformDoc(PROVISION, id, {
    ...current,
    status: 'running',
    startedAt: now,
    attemptCount: Number(current.attemptCount ?? 0) + 1,
    updatedAt: now,
    errorMessage: null,
  });
  return { id };
}

export async function claimQueuedProvisioningTwigga(id: string) {
  return claimProvisioning(id, 'queued');
}

export async function claimFailedProvisioningForRetryTwigga(id: string) {
  return claimProvisioning(id, 'failed');
}

export async function updateChurchLifecycleTwigga(
  churchId: string,
  lifecycleStatus: string,
  actorUserId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(churchId, 'church_profile'),
    'self',
  );
  if (!fields || fields.deletedAt) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(churchCollection(churchId, 'church_profile'), 'self', {
    ...fields,
    lifecycleStatus,
    updatedBy: actorUserId,
    updatedAt: now,
  });
  await twiggaSetDocument('church_index', churchId, {
    id: churchId,
    churchId,
    name: fields.name,
    slug: fields.slug,
    timezone: fields.timezone,
    defaultLocale: fields.defaultLocale,
    lifecycleStatus,
    createdAt: fields.createdAt,
    updatedAt: now,
    deletedAt: fields.deletedAt ?? null,
  });
}

export async function getChurchLifecycleTwigga(churchId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(churchId, 'church_profile'),
    'self',
  );
  if (!fields || fields.deletedAt) return null;
  return {
    id: churchId,
    name: String(fields.name ?? ''),
    slug: String(fields.slug ?? ''),
    lifecycleStatus: String(fields.lifecycleStatus ?? 'active'),
  };
}
