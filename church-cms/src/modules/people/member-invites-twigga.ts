import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const COLLECTION = 'member_invites';
const INDEX = 'identity/member_invite_index';

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export type MemberInviteDoc = {
  id: string;
  churchId: string;
  personId: string;
  email: string | null;
  phoneE164: string | null;
  tokenHash: string;
  expiresAt: string;
  acceptedAt: string | null;
  invitedByUserId: string | null;
  userAccountId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function toDoc(fields: Record<string, unknown>, id: string): MemberInviteDoc {
  return {
    id: String(fields.id ?? id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    tokenHash: String(fields.tokenHash),
    expiresAt: String(fields.expiresAt),
    acceptedAt: asString(fields.acceptedAt),
    invitedByUserId: asString(fields.invitedByUserId),
    userAccountId: asString(fields.userAccountId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export async function softDeleteOpenMemberInvitesTwigga(
  ctx: Ctx,
  personId: string,
): Promise<void> {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [{ fieldPath: 'personId', op: '==', value: personId }],
    limit: 50,
  });
  const now = new Date().toISOString();
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    if (row.fields.deletedAt || row.fields.acceptedAt) continue;
    const doc = toDoc(row.fields, row.id);
    await twiggaSetDocument(path(ctx.churchId), doc.id, {
      ...doc,
      deletedAt: now,
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    });
    await twiggaSetDocument(INDEX, doc.tokenHash, {
      id: doc.tokenHash,
      churchId: ctx.churchId,
      inviteId: doc.id,
      deletedAt: now,
      updatedAt: now,
    });
  }
}

export async function insertMemberInviteTwigga(
  ctx: Ctx,
  input: {
    id: string;
    personId: string;
    email: string | null;
    phoneE164: string | null;
    tokenHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  const now = new Date().toISOString();
  const doc: MemberInviteDoc = {
    id: input.id,
    churchId: ctx.churchId,
    personId: input.personId,
    email: input.email,
    phoneE164: input.phoneE164,
    tokenHash: input.tokenHash,
    expiresAt: input.expiresAt.toISOString(),
    acceptedAt: null,
    invitedByUserId: ctx.actor.userAccountId,
    userAccountId: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), doc.id, { ...doc });
  await twiggaSetDocument(INDEX, input.tokenHash, {
    id: input.tokenHash,
    churchId: ctx.churchId,
    inviteId: input.id,
    deletedAt: null,
    updatedAt: now,
  });
}

export async function findOpenMemberInviteByTokenHashTwigga(
  tokenHash: string,
): Promise<MemberInviteDoc | null> {
  const indexed = await twiggaGetDocument(INDEX, tokenHash);
  if (!indexed || indexed.deletedAt) return null;
  const churchId = asString(indexed.churchId);
  const inviteId = asString(indexed.inviteId);
  if (!churchId || !inviteId) return null;
  const fields = await twiggaGetDocument(path(churchId), inviteId);
  if (!fields || fields.deletedAt || fields.acceptedAt) return null;
  if (String(fields.churchId) !== churchId) return null;
  if (String(fields.tokenHash) !== tokenHash) return null;
  const expiresAt = new Date(String(fields.expiresAt));
  if (!(expiresAt.getTime() > Date.now())) return null;
  return toDoc(fields, inviteId);
}

export async function markMemberInviteAcceptedTwigga(
  invite: MemberInviteDoc,
  userAccountId: string,
): Promise<void> {
  const now = new Date().toISOString();
  await twiggaSetDocument(path(invite.churchId), invite.id, {
    ...invite,
    acceptedAt: now,
    userAccountId,
    updatedAt: now,
    updatedBy: userAccountId,
  });
  await twiggaSetDocument(INDEX, invite.tokenHash, {
    id: invite.tokenHash,
    churchId: invite.churchId,
    inviteId: invite.id,
    deletedAt: now,
    updatedAt: now,
  });
}
