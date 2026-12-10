import { hashPinTwigga } from './pin-hash';

import {
  twiggaDeleteDocument,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const CREDENTIALS = 'identity/credentials';
const SESSIONS = 'identity/sessions';

export type CredentialDoc = {
  id: string;
  userAccountId: string;
  passwordHash: string;
  twoFactorEnabled: boolean;
  displayName: string | null;
  email: string | null;
  phoneE164: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export async function getCredentialTwigga(
  userAccountId: string,
): Promise<CredentialDoc | null> {
  const fields = await twiggaGetDocument(CREDENTIALS, userAccountId);
  if (!fields || fields.deletedAt) return null;
  const passwordHash = asString(fields.passwordHash);
  if (!passwordHash) return null;
  return {
    id: String(fields.id ?? userAccountId),
    userAccountId: String(fields.userAccountId ?? userAccountId),
    passwordHash,
    twoFactorEnabled: fields.twoFactorEnabled === true,
    displayName: asString(fields.displayName),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    createdAt: String(fields.createdAt ?? new Date().toISOString()),
    updatedAt: String(fields.updatedAt ?? new Date().toISOString()),
    deletedAt: asString(fields.deletedAt),
  };
}

export async function provisionCredentialTwigga(input: {
  userAccountId: string;
  displayName: string;
  email: string;
  phoneE164?: string | null;
  pin: string;
  twoFactorEnabled: boolean;
}): Promise<void> {
  const now = new Date().toISOString();
  const passwordHash = await hashPinTwigga(input.pin);
  const existing = await twiggaGetDocument(CREDENTIALS, input.userAccountId);
  const existingAccount = await twiggaGetDocument(
    'identity/user_accounts',
    input.userAccountId,
  );
  if (existingAccount) {
    await twiggaSetDocument('identity/user_accounts', input.userAccountId, {
      ...existingAccount,
      twoFactorEnabled: input.twoFactorEnabled,
      updatedAt: now,
    });
  }
  await twiggaSetDocument(CREDENTIALS, input.userAccountId, {
    id: input.userAccountId,
    userAccountId: input.userAccountId,
    passwordHash,
    twoFactorEnabled: input.twoFactorEnabled,
    displayName: input.displayName,
    email: input.email,
    phoneE164: input.phoneE164 ?? null,
    createdAt: asString(existing?.createdAt) ?? now,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function updateCredentialPinTwigga(
  userAccountId: string,
  pin: string,
): Promise<boolean> {
  const existing = await getCredentialTwigga(userAccountId);
  if (!existing) return false;
  const passwordHash = await hashPinTwigga(pin);
  await twiggaSetDocument(CREDENTIALS, userAccountId, {
    ...existing,
    passwordHash,
    updatedAt: new Date().toISOString(),
    deletedAt: null,
  });
  await deleteSessionsForUserTwigga(userAccountId);
  return true;
}

export async function deleteSessionsForUserTwigga(
  userAccountId: string,
): Promise<number> {
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  let deleted = 0;
  for (const row of rows) {
    if (String(row.fields.userAccountId ?? '') !== userAccountId) continue;
    const id = String(row.fields.id ?? row.id);
    await twiggaDeleteDocument(SESSIONS, id);
    deleted += 1;
  }
  return deleted;
}

export async function listSessionsForUserTwigga(userAccountId: string) {
  const now = Date.now();
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  return rows
    .filter((r) => String(r.fields.userAccountId ?? '') === userAccountId)
    .filter((r) => {
      const expires =
        typeof r.fields.expiresAtMs === 'number' ? r.fields.expiresAtMs : 0;
      return expires > now;
    })
    .map((r) => ({
      id: String(r.fields.id ?? r.id),
      userAccountId: String(r.fields.userAccountId),
      createdAt: String(r.fields.createdAt ?? new Date().toISOString()),
      expiresAtMs:
        typeof r.fields.expiresAtMs === 'number' ? r.fields.expiresAtMs : now,
      activeChurchId:
        typeof r.fields.activeChurchId === 'string'
          ? r.fields.activeChurchId
          : null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
}

export async function getSessionOwnerTwigga(sessionId: string) {
  const fields = await twiggaGetDocument(SESSIONS, sessionId);
  if (!fields) return null;
  return {
    id: String(fields.id ?? sessionId),
    userAccountId: String(fields.userAccountId ?? ''),
  };
}

export async function deleteSessionTwigga(sessionId: string): Promise<void> {
  await twiggaDeleteDocument(SESSIONS, sessionId);
}

export async function deleteOtherSessionsTwigga(
  userAccountId: string,
  keepSessionId: string | null,
): Promise<number> {
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  let deleted = 0;
  for (const row of rows) {
    if (String(row.fields.userAccountId ?? '') !== userAccountId) continue;
    const id = String(row.fields.id ?? row.id);
    if (keepSessionId && id === keepSessionId) continue;
    await twiggaDeleteDocument(SESSIONS, id);
    deleted += 1;
  }
  return deleted;
}
