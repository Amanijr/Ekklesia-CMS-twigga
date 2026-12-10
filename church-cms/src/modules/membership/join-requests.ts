import { createHash, randomBytes } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import {
  generateMemberPin,
  provisionCredentialAccount,
} from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import {
  conflict,
  notFound,
  validationFailed,
} from '@/platform/errors';
import {
  assertCanApproveMemberships,
  assertCanReadMemberships,
} from './policies';
import type {
  CreateJoinRequestBody,
  DecideJoinRequestBody,
  ListJoinRequestsQuery,
  PublicChurchSearchQuery,
} from './join-request-schemas';
import { notifyJoinApproved } from './join-request-notify';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Public: safe church directory for registration search. */
export async function searchPublicChurches(query: PublicChurchSearchQuery) {
  const q = query.q.trim();
  if (q.length < 2) {
    throw validationFailed(
      [{ field: 'q', code: 'too_short', message: 'Search query must be at least 2 characters.' }],
    );
  }

  const { searchPublicChurchesTwigga } = await import('./join-requests-twigga');
  return { items: await searchPublicChurchesTwigga(q, query.limit) };
}

/** Public: submit a join request — no session granted. */
export async function createPublicJoinRequest(body: CreateJoinRequestBody) {
  
    return createPublicJoinRequestTwigga(body);
}

/** Public: applicant status poll (access token required). */
export async function getPublicJoinRequestStatus(
  requestId: string,
  accessToken: string,
) {
  
    return getPublicJoinRequestStatusTwigga(requestId, accessToken);
}

export async function listJoinRequests(ctx: Ctx, query: ListJoinRequestsQuery) {
  assertCanReadMemberships(ctx);
  const { listJoinRequestsTwigga } = await import('./join-requests-twigga');
  const rows = await listJoinRequestsTwigga(
    ctx.churchId,
    query.status,
    query.limit,
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      displayName: r.displayName,
      email: r.email,
      phoneE164: r.phoneE164,
      preferredLocale: r.preferredLocale,
      status: r.status,
      createdAt: new Date(r.createdAt).toISOString(),
      decidedAt: r.decidedAt ? new Date(r.decidedAt).toISOString() : null,
      decisionReason: r.decisionReason,
    })),
  };
}

export async function decideJoinRequest(
  ctx: Ctx,
  requestId: string,
  body: DecideJoinRequestBody,
) {
  assertCanApproveMemberships(ctx);
  
    return decideJoinRequestTwigga(ctx, requestId, body);
}

async function createPublicJoinRequestTwigga(body: CreateJoinRequestBody) {
  const db = getDb();
  const email = body.email?.trim().toLowerCase() || null;
  const phone = body.phoneE164.trim();
  const { getChurchById } = await import('@/modules/churches/repository');
  const church = await getChurchById(db, body.churchId);
  if (!church) throw notFound('Church not found.');
  if (church.lifecycleStatus !== 'active') {
    throw conflict('This church is not accepting join requests yet.');
  }

  const {
    identityAccountExistsByEmailTwigga,
    identityAccountExistsByPhoneTwigga,
  } = await import('@/modules/people/organisation-users-twigga');
  if (email && (await identityAccountExistsByEmailTwigga(email))) {
    throw conflict('An account with this email already exists. Sign in instead.');
  }
  if (await identityAccountExistsByPhoneTwigga(phone)) {
    throw conflict('An account with this phone already exists. Sign in instead.');
  }

  const {
    findPendingJoinRequestTwigga,
    insertJoinRequestTwigga,
  } = await import('./join-requests-twigga');
  const pending = await findPendingJoinRequestTwigga(
    body.churchId,
    phone,
    email,
  );
  if (pending) {
    throw conflict('A pending join request already exists for this church.');
  }

  const id = newId();
  const accessToken = newOpaqueToken();
  const now = new Date().toISOString();
  await insertJoinRequestTwigga({
    id,
    churchId: body.churchId,
    displayName: body.displayName.trim(),
    email,
    phoneE164: phone,
    preferredLocale: body.preferredLocale,
    status: 'pending',
    applicantAccessTokenHash: hashToken(accessToken),
    decisionReason: null,
    decidedAt: null,
    decidedByUserId: null,
    personId: null,
    userAccountId: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  return {
    id,
    churchId: body.churchId,
    churchName: church.name,
    status: 'pending' as const,
    accessToken,
    message:
      'Your request was submitted. The church will review it before you can sign in.',
  };
}

async function getPublicJoinRequestStatusTwigga(
  requestId: string,
  accessToken: string,
) {
  const db = getDb();
  const { getJoinRequestByIdTwigga } = await import('./join-requests-twigga');
  const row = await getJoinRequestByIdTwigga(requestId);
  if (!row) throw notFound('Join request not found.');
  if (
    !row.applicantAccessTokenHash ||
    row.applicantAccessTokenHash !== hashToken(accessToken)
  ) {
    throw notFound('Join request not found.');
  }

  const { getChurchById } = await import('@/modules/churches/repository');
  const church = await getChurchById(db, row.churchId);
  const stage =
    row.status === 'approved'
      ? ('approved' as const)
      : row.status === 'rejected'
        ? ('rejected' as const)
        : ('pending' as const);

  const steps = [
    { key: 'submitted', state: 'done' as const },
    {
      key: 'review',
      state:
        stage === 'pending'
          ? ('current' as const)
          : stage === 'rejected'
            ? ('failed' as const)
            : ('done' as const),
    },
    {
      key: 'ready',
      state:
        stage === 'approved'
          ? ('current' as const)
          : ('upcoming' as const),
    },
  ];

  return {
    id: row.id,
    status: row.status,
    stage,
    displayName: row.displayName,
    churchName: church?.name ?? '',
    preferredLocale: row.preferredLocale,
    createdAt: new Date(row.createdAt).toISOString(),
    decidedAt: row.decidedAt ? new Date(row.decidedAt).toISOString() : null,
    decisionReason:
      stage === 'rejected' ? row.decisionReason?.trim() || null : null,
    steps,
  };
}

async function decideJoinRequestTwigga(
  ctx: Ctx,
  requestId: string,
  body: DecideJoinRequestBody,
) {
  const db = getDb();
  const {
    getJoinRequestInChurchTwigga,
    updateJoinRequestTwigga,
  } = await import('./join-requests-twigga');
  const request = await getJoinRequestInChurchTwigga(ctx.churchId, requestId);
  if (!request) throw notFound();
  if (request.status !== 'pending') {
    throw conflict('This join request was already decided.');
  }

  if (body.outcome === 'rejected') {
    await updateJoinRequestTwigga(request, {
      status: 'rejected',
      decidedByUserId: ctx.actor.userAccountId,
      decidedAt: new Date().toISOString(),
      decisionReason: body.reason?.trim() || null,
    });
    await writeAudit(db, ctx, {
      action: 'join_request.rejected',
      entityType: 'church_join_request',
      entityId: requestId,
      metadata: sanitizeAuditMetadata({ reason: body.reason ?? null }),
    });
    return { id: requestId, status: 'rejected' as const };
  }

  const email = request.email?.trim().toLowerCase() || null;
  const phone = request.phoneE164?.trim() || null;
  if (!phone) {
    throw validationFailed([
      {
        field: 'phoneE164',
        code: 'required',
        message: 'Cannot approve: join request has no phone (required for login).',
      },
    ]);
  }

  const { getRoleByCode, insertRoleAssignment } = await import(
    '@/modules/access-control/repository'
  );
  const memberRole = await getRoleByCode(db, ctx, 'member');
  if (!memberRole) {
    throw validationFailed([
      {
        field: 'role',
        code: 'missing',
        message: 'Church has no member role configured.',
      },
    ]);
  }

  const { insertPerson } = await import('@/modules/people/repository');
  const { insertMembership } = await import('./repository');
  const {
    upsertIdentityAccountTwigga,
    upsertOrganisationUserTwigga,
  } = await import('@/modules/people/organisation-users-twigga');
  const { getChurchById } = await import('@/modules/churches/repository');

  const userAccountId = newId();
  const pin = generateMemberPin();
  const personId = await insertPerson(db, ctx, {
    displayName: request.displayName,
    fullName: request.displayName,
    preferredLocale: request.preferredLocale,
    directoryOptIn: false,
    phoneE164: phone,
    email: email ?? undefined,
  });

  await upsertIdentityAccountTwigga({
    userAccountId,
    email,
    phoneE164: phone,
    status: 'active',
    preferredLocale: request.preferredLocale,
    actorUserId: ctx.actor.userAccountId,
    create: true,
  });

  await upsertOrganisationUserTwigga({
    churchId: ctx.churchId,
    userAccountId,
    personId,
    status: 'active',
    email,
    phoneE164: phone,
    actorUserId: ctx.actor.userAccountId,
  });

  await insertMembership(db, ctx, {
    personId,
    membershipType: 'individual',
    status: 'active',
  });

  await insertRoleAssignment(db, ctx, {
    userAccountId,
    roleId: memberRole.id,
    scopeType: 'church',
  });

  const authEmail = email ?? `${userAccountId}@phone.users.local`;
  await provisionCredentialAccount(db, {
    userAccountId,
    displayName: request.displayName,
    email: authEmail,
    phoneE164: phone,
    pin,
    twoFactorEnabled: false,
  });

  await updateJoinRequestTwigga(request, {
    status: 'approved',
    decidedByUserId: ctx.actor.userAccountId,
    decidedAt: new Date().toISOString(),
    decisionReason: body.reason?.trim() || null,
    personId,
    userAccountId,
  });

  await writeAudit(db, ctx, {
    action: 'join_request.approved',
    entityType: 'church_join_request',
    entityId: requestId,
    metadata: sanitizeAuditMetadata({
      userAccountId,
      personId,
      email,
      phoneE164: phone,
    }),
  });

  const church = await getChurchById(db, ctx.churchId);
  const notify = await notifyJoinApproved({
    churchName: church?.name ?? 'your church',
    phoneE164: phone,
    email,
    pin,
    locale: request.preferredLocale as 'en' | 'sw',
  });

  return {
    id: requestId,
    status: 'approved' as const,
    member: {
      userAccountId,
      personId,
      email,
      phoneE164: phone,
      initialPin: pin,
    },
    notify,
  };
}
