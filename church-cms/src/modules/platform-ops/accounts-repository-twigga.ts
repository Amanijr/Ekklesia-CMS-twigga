import { churchCollection } from '@/platform/db/tenant-docs';
import {
  getPlatformDoc,
  listChurchIds,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';
import {
  twiggaDeleteDocument,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const OPERATORS = 'platform/operators';
const SERVICE = 'platform/service_accounts';
const SESSIONS = 'identity/sessions';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export async function getOperatorByIdTwigga(id: string) {
  const fields = await getPlatformDoc(OPERATORS, id);
  if (!fields || fields.deletedAt) return null;
  const account = await twiggaGetDocument(
    'identity/user_accounts',
    String(fields.userAccountId),
  );
  return {
    id: String(fields.id ?? id),
    userAccountId: String(fields.userAccountId),
    status: String(fields.status ?? 'active'),
    permissions: Array.isArray(fields.permissions) ? fields.permissions : [],
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt ?? fields.createdAt)),
    email: asString(account?.email),
    phoneE164: asString(account?.phoneE164),
    accountStatus: asString(account?.status),
  };
}

export async function countActivePlatformAdminsTwigga(
  exceptOperatorId?: string,
) {
  const rows = await listPlatformDocs(OPERATORS, 200);
  return rows.filter((r) => {
    if (r.fields.deletedAt) return false;
    if (String(r.fields.status) !== 'active') return false;
    if (exceptOperatorId && String(r.fields.id ?? r.id) === exceptOperatorId) {
      return false;
    }
    const perms = Array.isArray(r.fields.permissions)
      ? r.fields.permissions
      : [];
    return (
      perms.includes('platform:admin') ||
      perms.includes('platform:operators_manage')
    );
  }).length;
}

export async function updateOperatorTwigga(
  id: string,
  patch: { status?: string; permissions?: string[]; updatedBy: string },
) {
  const current = await getPlatformDoc(OPERATORS, id);
  if (!current) return;
  await setPlatformDoc(OPERATORS, id, {
    ...current,
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.permissions !== undefined
      ? { permissions: patch.permissions }
      : {}),
    updatedBy: patch.updatedBy,
    updatedAt: new Date().toISOString(),
  });
}

export async function getAuthUserSecurityTwigga(userAccountId: string) {
  const account = await twiggaGetDocument(
    'identity/user_accounts',
    userAccountId,
  );
  if (!account || account.deletedAt) return null;
  const cred = await twiggaGetDocument('identity/credentials', userAccountId);
  return {
    id: userAccountId,
    email: asString(account.email) ?? '',
    name:
      asString(cred?.displayName) ??
      asString(account.displayName) ??
      asString(account.email) ??
      '',
    twoFactorEnabled: cred
      ? cred.twoFactorEnabled === true
      : Boolean(account.twoFactorEnabled),
    emailVerified: account.emailVerified !== false,
  };
}

export async function countSessionsForUserTwigga(userAccountId: string) {
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  const now = Date.now();
  return rows.filter(
    (r) =>
      String(r.fields.userAccountId) === userAccountId &&
      Number(r.fields.expiresAtMs ?? 0) > now,
  ).length;
}

export async function listSessionsTwigga(query: {
  userAccountId?: string;
  limit: number;
}) {
  const now = Date.now();
  let rows = (await twiggaQueryDocuments(SESSIONS, { limit: 500 })).filter(
    (r) => Number(r.fields.expiresAtMs ?? 0) > now,
  );
  if (query.userAccountId) {
    rows = rows.filter(
      (r) => String(r.fields.userAccountId) === query.userAccountId,
    );
  }
  rows.sort((a, b) =>
    String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
  );
  const out = [];
  for (const r of rows.slice(0, query.limit)) {
    const userId = String(r.fields.userAccountId);
    const account = await twiggaGetDocument('identity/user_accounts', userId);
    out.push({
      id: String(r.fields.id ?? r.id),
      userId,
      expiresAt: new Date(Number(r.fields.expiresAtMs ?? 0)),
      createdAt: new Date(String(r.fields.createdAt)),
      ipAddress: null,
      userAgent: null,
      activeChurchId: asString(r.fields.activeChurchId),
      email: asString(account?.email),
      name: asString(account?.displayName) ?? asString(account?.email),
    });
  }
  return out;
}

export async function revokeSessionsForUserTwigga(userAccountId: string) {
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  let n = 0;
  for (const r of rows) {
    if (String(r.fields.userAccountId) !== userAccountId) continue;
    await twiggaDeleteDocument(SESSIONS, String(r.fields.id ?? r.id));
    n += 1;
  }
  return n;
}

export async function listTenantAccountsTwigga(
  churchId: string,
  query: { q?: string; status?: string; limit: number },
) {
  const orgs = await twiggaQueryDocuments(
    churchCollection(churchId, 'organisation_users'),
    { limit: 500 },
  );
  const out = [];
  for (const org of orgs) {
    if (org.fields.deletedAt) continue;
    if (String(org.fields.churchId) !== churchId) continue;
    const userAccountId = String(org.fields.userAccountId);
    const account = await twiggaGetDocument(
      'identity/user_accounts',
      userAccountId,
    );
    if (!account || account.deletedAt) continue;
    if (query.status && String(account.status) !== query.status) continue;
    const personId = asString(org.fields.personId);
    const person = personId
      ? await twiggaGetDocument(churchCollection(churchId, 'people'), personId)
      : null;
    const displayName = asString(person?.displayName) ?? '';
    const email = asString(account.email) ?? '';
    const phone = asString(account.phoneE164) ?? '';
    if (query.q?.trim()) {
      const needle = query.q.trim().toLowerCase();
      const hay = `${email} ${displayName} ${phone}`.toLowerCase();
      if (!hay.includes(needle)) continue;
    }
    out.push({
      organisationUserId: String(org.fields.id ?? org.id),
      userAccountId,
      orgStatus: String(org.fields.status ?? 'active'),
      accountStatus: String(account.status ?? 'active'),
      email: asString(account.email),
      phoneE164: asString(account.phoneE164),
      displayName: displayName || null,
      personId,
      createdAt: new Date(String(org.fields.createdAt)),
    });
  }
  out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return out.slice(0, query.limit);
}

export async function findTenantAccountTwigga(
  churchId: string,
  userAccountId: string,
) {
  const orgs = await twiggaQueryDocuments(
    churchCollection(churchId, 'organisation_users'),
    { limit: 500 },
  );
  const org = orgs.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === churchId &&
      String(r.fields.userAccountId) === userAccountId,
  );
  if (!org) return null;
  const account = await twiggaGetDocument(
    'identity/user_accounts',
    userAccountId,
  );
  if (!account || account.deletedAt) return null;
  return {
    organisationUserId: String(org.fields.id ?? org.id),
    userAccountId,
    orgStatus: String(org.fields.status ?? 'active'),
    accountStatus: String(account.status ?? 'active'),
    email: asString(account.email),
  };
}

export async function updateUserAccountStatusTwigga(
  userAccountId: string,
  status: string,
  actorUserId: string,
) {
  const current = await twiggaGetDocument(
    'identity/user_accounts',
    userAccountId,
  );
  if (!current) return;
  await twiggaSetDocument('identity/user_accounts', userAccountId, {
    ...current,
    status,
    updatedBy: actorUserId,
    updatedAt: new Date().toISOString(),
  });
}

export async function listServiceAccountsTwigga() {
  const rows = (await listPlatformDocs(SERVICE, 200))
    .filter((r) => !r.fields.deletedAt)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.map((r) => ({
    id: String(r.fields.id ?? r.id),
    name: String(r.fields.name),
    purpose: String(r.fields.purpose ?? ''),
    ownerUserId: asString(r.fields.ownerUserId),
    status: String(r.fields.status ?? 'active'),
    scopes: Array.isArray(r.fields.scopes) ? r.fields.scopes : [],
    environment: String(r.fields.environment ?? ''),
    credentialPrefix: asString(r.fields.credentialPrefix),
    expiresAt: r.fields.expiresAt
      ? new Date(String(r.fields.expiresAt))
      : null,
    lastUsedAt: r.fields.lastUsedAt
      ? new Date(String(r.fields.lastUsedAt))
      : null,
    revokedAt: r.fields.revokedAt
      ? new Date(String(r.fields.revokedAt))
      : null,
    createdAt: new Date(String(r.fields.createdAt)),
  }));
}

export async function getServiceAccountByIdTwigga(id: string) {
  const fields = await getPlatformDoc(SERVICE, id);
  if (!fields || fields.deletedAt) return null;
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function findServiceAccountByNameTwigga(name: string) {
  const rows = await listPlatformDocs(SERVICE, 200);
  const match = rows.find(
    (r) => !r.fields.deletedAt && String(r.fields.name) === name,
  );
  return match ? { id: String(match.fields.id ?? match.id) } : null;
}

export async function insertServiceAccountTwigga(input: {
  id: string;
  name: string;
  purpose: string;
  ownerUserId?: string | null;
  scopes: string[];
  environment: string;
  credentialHash: string;
  credentialPrefix: string;
  expiresAt?: Date | null;
  actorUserId: string;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(SERVICE, input.id, {
    id: input.id,
    name: input.name,
    purpose: input.purpose,
    ownerUserId: input.ownerUserId ?? null,
    status: 'active',
    scopes: input.scopes,
    environment: input.environment,
    credentialHash: input.credentialHash,
    credentialPrefix: input.credentialPrefix,
    expiresAt: input.expiresAt ? input.expiresAt.toISOString() : null,
    lastUsedAt: null,
    revokedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
}

export async function updateServiceAccountCredentialsTwigga(
  id: string,
  input: {
    credentialHash: string;
    credentialPrefix: string;
    actorUserId: string;
  },
) {
  const current = await getPlatformDoc(SERVICE, id);
  if (!current) return;
  await setPlatformDoc(SERVICE, id, {
    ...current,
    credentialHash: input.credentialHash,
    credentialPrefix: input.credentialPrefix,
    status: 'active',
    revokedAt: null,
    updatedBy: input.actorUserId,
    updatedAt: new Date().toISOString(),
  });
}

export async function revokeServiceAccountTwigga(
  id: string,
  actorUserId: string,
) {
  const current = await getPlatformDoc(SERVICE, id);
  if (!current) return;
  await setPlatformDoc(SERVICE, id, {
    ...current,
    status: 'revoked',
    revokedAt: new Date().toISOString(),
    credentialHash: null,
    updatedBy: actorUserId,
    updatedAt: new Date().toISOString(),
  });
}

export async function listChurchesBriefTwigga() {
  const ids = await listChurchIds();
  const out = [];
  for (const churchId of ids) {
    const fields = await twiggaGetDocument(
      churchCollection(churchId, 'church_profile'),
      'self',
    );
    if (!fields || fields.deletedAt) continue;
    out.push({
      id: churchId,
      name: String(fields.name ?? ''),
      slug: String(fields.slug ?? ''),
      lifecycleStatus: String(fields.lifecycleStatus ?? 'active'),
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out.slice(0, 200);
}
