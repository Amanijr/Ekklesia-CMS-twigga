import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { allocateChurchCodeTwigga } from '@/modules/organisation/units-twigga';
import type {
  MembershipApplicationStatus,
  MembershipDecisionOutcome,
  MembershipStatus,
  MembershipType,
} from './constants';

const MEMBERSHIPS = 'memberships';
const APPLICATIONS = 'membership_applications';

export type MembershipHistoryDoc = {
  id: string;
  membershipId: string;
  fromStatus: string | null;
  toStatus: string;
  changedByUserId: string | null;
  effectiveAt: string;
  reason: string | null;
};

export type MembershipDoc = {
  id: string;
  churchId: string;
  personId: string;
  householdId: string | null;
  membershipType: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  memberCode: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  history: MembershipHistoryDoc[];
  displayName: string | null;
};

function membershipsPath(churchId: string): string {
  return churchCollection(churchId, MEMBERSHIPS);
}

function applicationsPath(churchId: string): string {
  return churchCollection(churchId, APPLICATIONS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function toMembershipDoc(fields: Record<string, unknown>): MembershipDoc {
  const history = Array.isArray(fields.history) ? fields.history : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    householdId: asString(fields.householdId),
    membershipType: String(fields.membershipType ?? 'individual'),
    status: String(fields.status),
    effectiveFrom: String(fields.effectiveFrom),
    effectiveTo: asString(fields.effectiveTo),
    memberCode: asString(fields.memberCode),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    displayName: asString(fields.displayName),
    history: history
      .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
      .map((h) => ({
        id: String(h.id),
        membershipId: String(h.membershipId ?? fields.id),
        fromStatus: asString(h.fromStatus),
        toStatus: String(h.toStatus),
        changedByUserId: asString(h.changedByUserId),
        effectiveAt: String(h.effectiveAt ?? fields.updatedAt),
        reason: asString(h.reason),
      })),
  };
}

export function membershipRowFromDoc(doc: MembershipDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    personId: doc.personId,
    householdId: doc.householdId,
    membershipType: doc.membershipType,
    status: doc.status,
    effectiveFrom: doc.effectiveFrom,
    effectiveTo: doc.effectiveTo,
    memberCode: doc.memberCode,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

async function loadMembership(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(membershipsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toMembershipDoc(fields);
}

async function saveMembership(doc: MembershipDoc) {
  await twiggaSetDocument(membershipsPath(doc.churchId), doc.id, { ...doc });
}

export async function listMembershipsForChurchTwigga(
  ctx: Ctx,
  options: { status?: MembershipStatus; q?: string; limit: number; cursor?: string },
) {
  const rows = await twiggaQueryDocuments(membershipsPath(ctx.churchId), {
    limit: 500,
  });
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMembershipDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (options.status) {
    docs = docs.filter((d) => d.status === options.status);
  }
  if (options.cursor) {
    docs = docs.filter((d) => d.id > options.cursor!);
  }
  if (options.q) {
    const q = options.q.toLowerCase();
    docs = docs.filter((d) => (d.displayName ?? '').toLowerCase().includes(q));
  }
  return docs.slice(0, options.limit + 1).map((d) => ({
    id: d.id,
    personId: d.personId,
    householdId: d.householdId,
    membershipType: d.membershipType,
    status: d.status,
    effectiveFrom: d.effectiveFrom,
    effectiveTo: d.effectiveTo,
  }));
}

export async function insertMembershipTwigga(
  ctx: Ctx,
  input: {
    personId: string;
    membershipType: MembershipType;
    status: MembershipStatus;
    householdId?: string;
    effectiveFrom?: string;
  },
) {
  const id = newId();
  const now = new Date().toISOString();
  const memberCode = await allocateChurchCodeTwigga(ctx.churchId, 'member');
  const effectiveFrom =
    input.effectiveFrom ?? new Date().toISOString().slice(0, 10);
  const doc: MembershipDoc = {
    id,
    churchId: ctx.churchId,
    personId: input.personId,
    householdId: input.householdId ?? null,
    membershipType: input.membershipType,
    status: input.status,
    effectiveFrom,
    effectiveTo: null,
    memberCode,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    displayName: null,
    history: [
      {
        id: newId(),
        membershipId: id,
        fromStatus: null,
        toStatus: input.status,
        changedByUserId: ctx.actor.userAccountId,
        effectiveAt: now,
        reason: 'created',
      },
    ],
  };
  await saveMembership(doc);
  return id;
}

async function membershipsForPerson(ctx: Ctx, personId: string) {
  const matches: MembershipDoc[] = [];
  let cursor: string | undefined;
  do {
    const rows = await twiggaQueryDocuments(membershipsPath(ctx.churchId), {
      filters: [{ fieldPath: 'personId', op: '==', value: personId }],
      limit: 100,
      startAfterDocId: cursor,
    });
    for (const row of rows) {
      assertTenantDoc(ctx, row.fields);
      const membership = toMembershipDoc(row.fields);
      if (!membership.deletedAt && membership.personId === personId) matches.push(membership);
    }
    const next = rows.at(-1)?.id;
    if (rows.length < 100 || !next || next === cursor) break;
    cursor = next;
  } while (cursor);
  return matches;
}

export async function getMembershipForPersonTwigga(ctx: Ctx, personId: string) {
  const match = (await membershipsForPerson(ctx, personId))[0];
  return match ? membershipRowFromDoc(match) : null;
}

/** Non-deleted membership rows for a person (used for reconcile conflict checks). */
export async function countMembershipsForPersonTwigga(
  ctx: Ctx,
  personId: string,
): Promise<number> {
  return (await membershipsForPerson(ctx, personId)).length;
}

export async function createVisitorMembershipTwigga(
  ctx: Ctx,
  personId: string,
  options?: { membershipType?: MembershipType; householdId?: string },
) {
  const id = newId();
  const today = new Date().toISOString().slice(0, 10);
  const memberCode = await allocateChurchCodeTwigga(ctx.churchId, 'member');
  const now = new Date().toISOString();
  const doc: MembershipDoc = {
    id,
    churchId: ctx.churchId,
    personId,
    householdId: options?.householdId ?? null,
    membershipType: options?.membershipType ?? 'individual',
    status: 'visitor',
    effectiveFrom: today,
    effectiveTo: null,
    memberCode,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    displayName: null,
    history: [
      {
        id: newId(),
        membershipId: id,
        fromStatus: null,
        toStatus: 'visitor',
        changedByUserId: ctx.actor.userAccountId,
        effectiveAt: now,
        reason: 'created',
      },
    ],
  };
  await saveMembership(doc);
  return id;
}

export async function getMembershipByIdTwigga(
  ctx: Ctx,
  membershipId: string,
) {
  const fields = await twiggaGetDocument(
    membershipsPath(ctx.churchId),
    membershipId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return membershipRowFromDoc(toMembershipDoc(fields));
}

export async function getMembershipDocTwigga(ctx: Ctx, membershipId: string) {
  return loadMembership(ctx, membershipId);
}

export async function updateMembershipStatusTwigga(
  ctx: Ctx,
  membershipId: string,
  toStatus: MembershipStatus,
  reason?: string,
) {
  const current = await loadMembership(ctx, membershipId);
  if (!current) return null;
  const now = new Date().toISOString();
  const fromStatus = current.status;
  current.status = toStatus;
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  current.history.push({
    id: newId(),
    membershipId,
    fromStatus,
    toStatus,
    changedByUserId: ctx.actor.userAccountId,
    effectiveAt: now,
    reason: reason ?? null,
  });
  await saveMembership(current);
  const orgStatus = toStatus === 'inactive' ? 'inactive' : 'active';
  const orgRows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'organisation_users'),
    {
      filters: [{ fieldPath: 'personId', op: '==', value: current.personId }],
      limit: 20,
    },
  );
  for (const row of orgRows) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.churchId) !== ctx.churchId) continue;
    if (String(row.fields.personId) !== current.personId) continue;
    await twiggaSetDocument(
      churchCollection(ctx.churchId, 'organisation_users'),
      row.id,
      {
        ...row.fields,
        status: orgStatus,
        updatedAt: now,
        updatedBy: ctx.actor.userAccountId,
      },
    );
  }
  return membershipRowFromDoc(current);
}

export async function listMembershipStatusHistoryTwigga(
  ctx: Ctx,
  membershipId: string,
) {
  const membership = await getMembershipByIdTwigga(ctx, membershipId);
  if (!membership) return null;
  const doc = await loadMembership(ctx, membershipId);
  const rows = (doc?.history ?? [])
    .slice()
    .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt))
    .slice(0, 200)
    .map((h) => ({
      id: h.id,
      membershipId: h.membershipId,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedByUserId: h.changedByUserId,
      effectiveAt: new Date(h.effectiveAt),
      reason: h.reason,
    }));
  return { membership, rows };
}

export async function insertMembershipApplicationTwigga(
  ctx: Ctx,
  input: { personId: string; householdId?: string },
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(applicationsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId: input.personId,
    householdId: input.householdId ?? null,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    decisions: [],
  });
  return id;
}

export async function listMembershipApplicationsTwigga(
  ctx: Ctx,
  status: MembershipApplicationStatus,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(applicationsPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: status }],
    limit,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt)
    .map((f) => ({
      id: String(f.id),
      churchId: String(f.churchId),
      personId: String(f.personId),
      householdId: asString(f.householdId),
      status: String(f.status),
      createdAt: new Date(String(f.createdAt)),
      updatedAt: new Date(String(f.updatedAt)),
      createdBy: asString(f.createdBy),
      updatedBy: asString(f.updatedBy),
      deletedAt: f.deletedAt ? new Date(String(f.deletedAt)) : null,
    }));
}

export async function getMembershipApplicationByIdTwigga(
  ctx: Ctx,
  applicationId: string,
) {
  const fields = await twiggaGetDocument(
    applicationsPath(ctx.churchId),
    applicationId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    householdId: asString(fields.householdId),
    status: String(fields.status),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

export async function setMembershipApplicationStatusTwigga(
  ctx: Ctx,
  applicationId: string,
  status: MembershipApplicationStatus,
) {
  const current = await getMembershipApplicationByIdTwigga(ctx, applicationId);
  if (!current) return;
  await twiggaSetDocument(applicationsPath(ctx.churchId), applicationId, {
    id: current.id,
    churchId: current.churchId,
    personId: current.personId,
    householdId: current.householdId,
    status,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: current.createdBy,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
  });
}

export async function insertMembershipDecisionTwigga(
  ctx: Ctx,
  applicationId: string,
  outcome: MembershipDecisionOutcome,
  reason?: string,
) {
  const fields = await twiggaGetDocument(
    applicationsPath(ctx.churchId),
    applicationId,
  );
  if (!fields) return applicationId;
  assertTenantDoc(ctx, fields);
  const id = newId();
  const decisions = Array.isArray(fields.decisions) ? [...fields.decisions] : [];
  decisions.push({
    id,
    applicationId,
    decidedByUserId: ctx.actor.userAccountId,
    outcome,
    reason: reason ?? null,
    decidedAt: new Date().toISOString(),
  });
  await twiggaSetDocument(applicationsPath(ctx.churchId), applicationId, {
    ...fields,
    decisions,
    updatedAt: new Date().toISOString(),
  });
  return id;
}

export async function activateMembershipForPersonTwigga(
  ctx: Ctx,
  personId: string,
  householdId: string | null | undefined,
  reason?: string,
) {
  const existingRow = await getMembershipForPersonTwigga(ctx, personId);
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  if (!existingRow) {
    const id = newId();
    const memberCode = await allocateChurchCodeTwigga(ctx.churchId, 'member');
    const doc: MembershipDoc = {
      id,
      churchId: ctx.churchId,
      personId,
      householdId: householdId ?? null,
      membershipType: 'individual',
      status: 'active',
      effectiveFrom: today,
      effectiveTo: null,
      memberCode,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
      displayName: null,
      history: [
        {
          id: newId(),
          membershipId: id,
          fromStatus: null,
          toStatus: 'active',
          changedByUserId: ctx.actor.userAccountId,
          effectiveAt: now,
          reason: reason ?? 'application_approved',
        },
      ],
    };
    await saveMembership(doc);
    return id;
  }

  const existing = await loadMembership(ctx, existingRow.id);
  if (!existing) return existingRow.id;

  if (existing.status !== 'active') {
    existing.status = 'active';
    existing.householdId =
      householdId !== undefined && householdId !== null
        ? householdId
        : existing.householdId;
    existing.effectiveFrom = today;
    existing.updatedAt = now;
    existing.updatedBy = ctx.actor.userAccountId;
    existing.history.push({
      id: newId(),
      membershipId: existing.id,
      fromStatus: existingRow.status,
      toStatus: 'active',
      changedByUserId: ctx.actor.userAccountId,
      effectiveAt: now,
      reason: reason ?? 'application_approved',
    });
    await saveMembership(existing);
  } else if (householdId && householdId !== existing.householdId) {
    existing.householdId = householdId;
    existing.updatedAt = now;
    existing.updatedBy = ctx.actor.userAccountId;
    await saveMembership(existing);
  }
  return existing.id;
}

export async function ensureMembershipMemberCodeTwigga(
  ctx: Ctx,
  membershipId: string,
): Promise<string | null> {
  const current = await loadMembership(ctx, membershipId);
  if (!current) return null;
  if (current.memberCode) return current.memberCode;
  current.memberCode = await allocateChurchCodeTwigga(ctx.churchId, 'member');
  current.updatedAt = new Date().toISOString();
  current.updatedBy = ctx.actor.userAccountId;
  await saveMembership(current);
  return current.memberCode;
}
