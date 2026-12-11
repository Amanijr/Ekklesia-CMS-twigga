import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { listChurchIds } from '@/platform/twigga/platform-docs';

const COLLECTION = 'organisation_users';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

export type OrganisationUserDoc = {
  id: string;
  churchId: string;
  userAccountId: string;
  personId: string | null;
  status: string;
  email: string | null;
  phoneE164: string | null;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function toDoc(
  churchId: string,
  id: string,
  fields: Record<string, unknown>,
): OrganisationUserDoc {
  return {
    id: String(fields.id ?? id),
    churchId: String(fields.churchId ?? churchId),
    userAccountId: String(fields.userAccountId ?? ''),
    personId: asString(fields.personId),
    status: String(fields.status ?? 'active'),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    onboardingCompletedAt: asString(fields.onboardingCompletedAt),
    createdAt: String(fields.createdAt ?? new Date().toISOString()),
    updatedAt: String(fields.updatedAt ?? new Date().toISOString()),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export async function findOrganisationUserTwigga(
  churchId: string,
  userAccountId: string,
  opts?: { activeOnly?: boolean },
): Promise<OrganisationUserDoc | null> {
  const rows = await twiggaQueryDocuments(path(churchId), {
    filters: [{ fieldPath: 'userAccountId', op: '==', value: userAccountId }],
    limit: 20,
  });
  const match = rows.find((r) => {
    if (r.fields.deletedAt) return false;
    if (String(r.fields.userAccountId ?? '') !== userAccountId) return false;
    if (opts?.activeOnly && String(r.fields.status ?? 'active') !== 'active') {
      return false;
    }
    return true;
  });
  if (!match) return null;
  const doc = toDoc(churchId, match.id, match.fields);
  if (doc.churchId !== churchId) return null;
  return doc;
}

export async function upsertOrganisationUserTwigga(input: {
  churchId: string;
  userAccountId: string;
  personId: string;
  status?: string;
  email?: string | null;
  phoneE164?: string | null;
  actorUserId: string;
}): Promise<OrganisationUserDoc> {
  const existing = await findOrganisationUserTwigga(
    input.churchId,
    input.userAccountId,
  );
  const now = new Date().toISOString();
  const doc: OrganisationUserDoc = existing
    ? {
        ...existing,
        personId: input.personId,
        status: input.status ?? 'active',
        email: input.email ?? existing.email,
        phoneE164: input.phoneE164 ?? existing.phoneE164,
        updatedAt: now,
        updatedBy: input.actorUserId,
        deletedAt: null,
      }
    : {
        id: newId(),
        churchId: input.churchId,
        userAccountId: input.userAccountId,
        personId: input.personId,
        status: input.status ?? 'active',
        email: input.email ?? null,
        phoneE164: input.phoneE164 ?? null,
        onboardingCompletedAt: null,
        createdAt: now,
        updatedAt: now,
        createdBy: input.actorUserId,
        updatedBy: input.actorUserId,
        deletedAt: null,
      };
  await twiggaSetDocument(path(input.churchId), doc.id, { ...doc });
  return doc;
}

export async function completeOrganisationUserOnboardingTwigga(
  churchId: string,
  orgUserId: string,
  actorUserId: string,
): Promise<void> {
  const fields = await twiggaGetDocument(path(churchId), orgUserId);
  if (!fields || fields.deletedAt) return;
  if (String(fields.churchId ?? churchId) !== churchId) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(path(churchId), orgUserId, {
    ...fields,
    onboardingCompletedAt: fields.onboardingCompletedAt ?? now,
    updatedAt: now,
    updatedBy: actorUserId,
  });
}

export async function findFirstActiveOrganisationForUserTwigga(
  userAccountId: string,
): Promise<{ churchId: string; personId: string | null } | null> {
  const churchIds = await listChurchIds();
  for (const churchId of churchIds) {
    const match = await findOrganisationUserTwigga(churchId, userAccountId, {
      activeOnly: true,
    });
    if (match) {
      return { churchId, personId: match.personId };
    }
  }
  return null;
}

export async function upsertIdentityAccountTwigga(input: {
  userAccountId: string;
  email: string | null;
  phoneE164: string | null;
  status?: string;
  preferredLocale?: string | null;
  actorUserId: string | null;
  create?: boolean;
}): Promise<void> {
  const current = await twiggaGetDocument(
    'identity/user_accounts',
    input.userAccountId,
  );
  const now = new Date().toISOString();
  await twiggaSetDocument('identity/user_accounts', input.userAccountId, {
    id: input.userAccountId,
    email: input.email ?? asString(current?.email),
    phoneE164: input.phoneE164 ?? asString(current?.phoneE164),
    status: input.status ?? String(current?.status ?? 'active'),
    preferredLocale:
      input.preferredLocale ?? asString(current?.preferredLocale) ?? 'sw',
    createdAt: asString(current?.createdAt) ?? now,
    updatedAt: now,
    createdBy: asString(current?.createdBy) ?? input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
}

export async function identityAccountExistsByEmailTwigga(
  email: string,
): Promise<boolean> {
  const rows = await twiggaQueryDocuments('identity/user_accounts', {
    limit: 200,
  });
  return rows.some(
    (r) => !r.fields.deletedAt && String(r.fields.email ?? '') === email,
  );
}

export async function identityAccountExistsByPhoneTwigga(
  phoneE164: string,
): Promise<boolean> {
  const rows = await twiggaQueryDocuments('identity/user_accounts', {
    limit: 200,
  });
  return rows.some(
    (r) =>
      !r.fields.deletedAt && String(r.fields.phoneE164 ?? '') === phoneE164,
  );
}
