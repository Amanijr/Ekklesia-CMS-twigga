/**
 * Shared Twigga bootstrap helpers.
 * Writes are additive: existing documents are left in place.
 * Never logs PINs, hashes, tokens, or OTPs.
 */
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { hashPinTwigga } from '../src/platform/auth/pin-hash.ts';
import { churchCollection } from '../src/platform/db/tenant-docs.ts';
import { newId } from '../src/platform/db/ids.ts';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '../src/platform/twigga/document.ts';
import { PERMISSION_CATALOGUE } from '../src/modules/access-control/permission-catalogue.ts';
import { DEFAULT_CHURCH_ROLES } from '../src/modules/platform-ops/role-bootstrap.ts';
import { DEFAULT_PLATFORM_PERMISSIONS } from '../src/modules/platform-ops/platform-permissions.ts';

export const PLACEHOLDER_CHURCH_ID = '00000000-0000-0000-0000-000000000000';

export const VERIFY = {
  churchId: '22222222-2222-4222-8222-222222222222',
  otherChurchId: '33333333-3333-4333-8333-333333333333',
  churchSlug: 'twigga-verify',
  otherSlug: 'twigga-verify-other',
  adminId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  financeId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
  memberId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
  otherAdminId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4',
  adminPersonId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
  financePersonId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
  memberPersonId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',
  otherPersonId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',
  adminEmail: 'verify.admin@example.test',
  financeEmail: 'verify.finance@example.test',
  memberEmail: 'verify.member@example.test',
  otherEmail: 'verify.other@example.test',
  adminPhone: '+255712000101',
  financePhone: '+255712000102',
  memberPhone: '+255712000103',
  otherPhone: '+255712000104',
} as const;

export function loadLocalEnv(): void {
  loadEnv({ path: resolve(process.cwd(), '.env.local') });
  loadEnv();
}

export function bootstrapPin(): string {
  const pin = process.env.TWIGGA_BOOTSTRAP_PIN || process.env.DEV_AUTH_PIN || '123456';
  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error('Bootstrap PIN must be 4–8 digits');
  }
  return pin;
}

export async function readDoc(
  collectionPath: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  try {
    return await twiggaGetDocument(collectionPath, id);
  } catch {
    return null;
  }
}

export async function queryDocs(
  collectionPath: string,
  limit = 200,
): Promise<Array<{ id: string; fields: Record<string, unknown> }>> {
  try {
    return await twiggaQueryDocuments(collectionPath, { limit });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('HTTP 404') || message.includes('HTTP 502')) return [];
    throw error;
  }
}

/** Create a document only when it is missing, and confirm the write is readable. */
export async function ensureDoc(
  collectionPath: string,
  id: string,
  fields: Record<string, unknown>,
): Promise<'created' | 'kept'> {
  const existing = await readDoc(collectionPath, id);
  if (existing) return 'kept';
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await twiggaSetDocument(collectionPath, id, fields);
    const written = await readDoc(collectionPath, id);
    if (written) return 'created';
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  throw new Error(`Twigga write was not readable: ${collectionPath}`);
}

export async function upsertPermissionCatalogue(): Promise<number> {
  const now = new Date().toISOString();
  let created = 0;
  for (const permission of PERMISSION_CATALOGUE) {
    const id = permission.code.replace(/:/g, '_');
    const result = await ensureDoc('catalog/permissions', id, {
      id,
      code: permission.code,
      description: permission.description,
      module: permission.module,
      sensitivity: permission.sensitivity,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    if (result === 'created') created += 1;
  }
  return created;
}

export async function writeSchemaMarkers(): Promise<void> {
  const deletedAt = new Date().toISOString();
  const markers: Array<[string, string, Record<string, unknown>]> = [
    [
      'identity/user_accounts',
      '_schema',
      {
        id: '_schema',
        churchId: PLACEHOLDER_CHURCH_ID,
        email: null,
        phoneE164: null,
        status: 'inactive',
        deletedAt,
      },
    ],
    [
      'identity/credentials',
      '_schema',
      {
        id: '_schema',
        userAccountId: '_schema',
        passwordHash: '',
        twoFactorEnabled: false,
        deletedAt,
      },
    ],
    [
      'church_index',
      '_schema',
      {
        id: '_schema',
        churchId: PLACEHOLDER_CHURCH_ID,
        name: 'schema',
        slug: '_schema',
        deletedAt,
      },
    ],
  ];
  for (const [collection, id, fields] of markers) {
    await ensureDoc(collection, id, fields);
  }
}

export async function findAccountIdByEmail(email: string): Promise<string | null> {
  const rows = await queryDocs('identity/user_accounts', 200);
  const match = rows.find(
    (row) => !row.fields.deletedAt && String(row.fields.email ?? '') === email,
  );
  if (!match) return null;
  return String(match.fields.id ?? match.id);
}

export async function ensureCredential(input: {
  userAccountId: string;
  displayName: string;
  email: string;
  phoneE164: string;
  twoFactorEnabled: boolean;
  pin: string;
}): Promise<void> {
  const existing = await readDoc('identity/credentials', input.userAccountId);
  if (existing?.passwordHash) {
    const account = await readDoc('identity/user_accounts', input.userAccountId);
    if (account) return;
  }
  const now = new Date().toISOString();
  const fields = {
    id: input.userAccountId,
    userAccountId: input.userAccountId,
    passwordHash: await hashPinTwigga(input.pin),
    twoFactorEnabled: input.twoFactorEnabled,
    displayName: input.displayName,
    email: input.email,
    phoneE164: input.phoneE164,
    createdAt: typeof existing?.createdAt === 'string' ? existing.createdAt : now,
    updatedAt: now,
    deletedAt: null,
  };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await twiggaSetDocument('identity/credentials', input.userAccountId, fields);
    const written = await readDoc('identity/credentials', input.userAccountId);
    if (written?.passwordHash) return;
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  throw new Error('Twigga credential write was not readable');
}

export async function ensurePlatformOperator(pin: string): Promise<string> {
  const email =
    process.env.PLATFORM_BOOTSTRAP_EMAIL?.trim().toLowerCase() ||
    'platform@example.test';
  const phone =
    process.env.PLATFORM_BOOTSTRAP_PHONE?.trim() || '+255712000104'.replace(
      '104',
      '100',
    );
  const name = process.env.PLATFORM_BOOTSTRAP_NAME?.trim() || 'Platform Operator';
  const existingId = await findAccountIdByEmail(email);
  const operatorId =
    existingId ||
    process.env.PLATFORM_BOOTSTRAP_USER_ID?.trim() ||
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const now = new Date().toISOString();

  await ensureDoc('identity/user_accounts', operatorId, {
    id: operatorId,
    email,
    phoneE164: phone.startsWith('+255') ? phone : '+255712000100',
    status: 'active',
    preferredLocale: 'en',
    twoFactorEnabled: true,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
  await ensureCredential({
    userAccountId: operatorId,
    displayName: name,
    email,
    phoneE164: '+255712000100',
    twoFactorEnabled: true,
    pin,
  });

  const operators = await queryDocs('platform/operators', 200);
  const match = operators.find(
    (row) =>
      !row.fields.deletedAt && String(row.fields.userAccountId) === operatorId,
  );
  if (!match) {
    const id = newId();
    await twiggaSetDocument('platform/operators', id, {
      id,
      userAccountId: operatorId,
      status: 'active',
      permissions: [...DEFAULT_PLATFORM_PERMISSIONS],
      createdAt: now,
      updatedAt: now,
      createdBy: operatorId,
      updatedBy: operatorId,
      deletedAt: null,
    });
  }
  return operatorId;
}

async function ensureRoles(
  churchId: string,
  actorUserId: string,
): Promise<Record<string, string>> {
  const existing = await queryDocs(churchCollection(churchId, 'roles'), 100);
  const byCode: Record<string, string> = {};
  for (const row of existing) {
    if (row.fields.deletedAt) continue;
    const roleId = String(row.fields.id ?? row.id);
    const confirmed = await readDoc(churchCollection(churchId, 'roles'), roleId);
    if (!confirmed || confirmed.deletedAt) continue;
    byCode[String(row.fields.code)] = roleId;
  }
  const now = new Date().toISOString();
  for (const roleDef of DEFAULT_CHURCH_ROLES) {
    if (byCode[roleDef.code]) {
      const roleId = byCode[roleDef.code];
      const existingRole = await readDoc(
        churchCollection(churchId, 'roles'),
        roleId,
      );
      const current = Array.isArray(existingRole?.permissionCodes)
        ? existingRole.permissionCodes.map(String)
        : [];
      const missing = roleDef.permissions.filter((code) => !current.includes(code));
      if (existingRole && missing.length > 0) {
        await twiggaSetDocument(churchCollection(churchId, 'roles'), roleId, {
          ...existingRole,
          permissionCodes: [...current, ...missing],
          updatedAt: now,
          updatedBy: actorUserId,
        });
      }
      continue;
    }
    const roleId = newId();
    await ensureDoc(churchCollection(churchId, 'roles'), roleId, {
      id: roleId,
      churchId,
      code: roleDef.code,
      name: roleDef.name,
      permissionCodes: [...roleDef.permissions],
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      deletedAt: null,
    });
    await ensureDoc('role_index', roleId, {
      id: roleId,
      churchId,
      deletedAt: null,
      updatedAt: now,
    });
    byCode[roleDef.code] = roleId;
  }
  return byCode;
}

async function ensureChurch(input: {
  churchId: string;
  name: string;
  slug: string;
  actorUserId: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await ensureDoc(churchCollection(input.churchId, 'church_profile'), 'self', {
    id: input.churchId,
    churchId: input.churchId,
    name: input.name,
    shortName: null,
    displayName: null,
    slug: input.slug,
    timezone: 'Africa/Dar_es_Salaam',
    defaultLocale: 'en',
    lifecycleStatus: 'active',
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await ensureDoc(churchCollection(input.churchId, 'church_settings'), 'self', {
    id: newId(),
    churchId: input.churchId,
    settings: {},
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await ensureDoc('church_slug_index', input.slug, {
    id: input.slug,
    slug: input.slug,
    churchId: input.churchId,
    deletedAt: null,
    updatedAt: now,
  });
  await ensureDoc('church_index', input.churchId, {
    id: input.churchId,
    churchId: input.churchId,
    name: input.name,
    slug: input.slug,
    timezone: 'Africa/Dar_es_Salaam',
    defaultLocale: 'en',
    lifecycleStatus: 'active',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  const types = await queryDocs(churchCollection(input.churchId, 'event_types'), 50);
  if (types.filter((row) => !row.fields.deletedAt).length === 0) {
    const defaults = [
      { code: 'sunday_service', name: 'Sunday Service' },
      { code: 'midweek_service', name: 'Midweek Service' },
      { code: 'special_event', name: 'Special Event' },
      { code: 'ministry_meeting', name: 'Ministry Meeting' },
    ];
    for (const row of defaults) {
      const id = newId();
      await ensureDoc(churchCollection(input.churchId, 'event_types'), id, {
        id,
        churchId: input.churchId,
        code: row.code,
        name: row.name,
        createdAt: now,
        updatedAt: now,
        createdBy: input.actorUserId,
        updatedBy: input.actorUserId,
        deletedAt: null,
      });
    }
  }
}

async function ensureChurchUser(input: {
  churchId: string;
  actorUserId: string;
  userAccountId: string;
  personId: string;
  orgId: string;
  membershipId: string;
  assignmentId: string;
  roleId: string;
  scopeType: string;
  displayName: string;
  email: string;
  phoneE164: string;
  twoFactorEnabled: boolean;
  pin: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await ensureDoc(churchCollection(input.churchId, 'people'), input.personId, {
    id: input.personId,
    churchId: input.churchId,
    displayName: input.displayName,
    fullName: input.displayName,
    dateOfBirth: null,
    gender: null,
    preferredLocale: 'en',
    directoryOptIn: false,
    photoMediaId: null,
    contacts: [],
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await ensureDoc('identity/user_accounts', input.userAccountId, {
    id: input.userAccountId,
    email: input.email,
    phoneE164: input.phoneE164,
    status: 'active',
    preferredLocale: 'en',
    twoFactorEnabled: input.twoFactorEnabled,
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await ensureCredential({
    userAccountId: input.userAccountId,
    displayName: input.displayName,
    email: input.email,
    phoneE164: input.phoneE164,
    twoFactorEnabled: input.twoFactorEnabled,
    pin: input.pin,
  });
  await ensureDoc(
    churchCollection(input.churchId, 'organisation_users'),
    input.orgId,
    {
      id: input.orgId,
      churchId: input.churchId,
      userAccountId: input.userAccountId,
      personId: input.personId,
      status: 'active',
      email: input.email,
      phoneE164: input.phoneE164,
      onboardingCompletedAt: now,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
  await ensureDoc(
    churchCollection(input.churchId, 'memberships'),
    input.membershipId,
    {
      id: input.membershipId,
      churchId: input.churchId,
      personId: input.personId,
      membershipType: 'individual',
      status: 'active',
      effectiveFrom: now.slice(0, 10),
      effectiveTo: null,
      history: [],
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
  await ensureDoc(
    churchCollection(input.churchId, 'role_assignments'),
    input.assignmentId,
    {
      id: input.assignmentId,
      churchId: input.churchId,
      userAccountId: input.userAccountId,
      roleId: input.roleId,
      scopeType: input.scopeType,
      organisationalUnitId: null,
      sourceAppointmentId: null,
      effectiveFrom: now,
      effectiveTo: null,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
  const assignment = await readDoc(
    churchCollection(input.churchId, 'role_assignments'),
    input.assignmentId,
  );
  const assignedRoleId =
    assignment && typeof assignment.roleId === 'string' ? assignment.roleId : '';
  const assignedRole = assignedRoleId
    ? await readDoc(churchCollection(input.churchId, 'roles'), assignedRoleId)
    : null;
  if (assignment && (!assignedRole || assignedRole.deletedAt)) {
    await twiggaSetDocument(
      churchCollection(input.churchId, 'role_assignments'),
      input.assignmentId,
      {
        ...assignment,
        roleId: input.roleId,
        updatedAt: new Date().toISOString(),
        deletedAt: null,
      },
    );
  }
}

export async function missingVerificationFixtures(): Promise<string[]> {
  const missing: string[] = [];
  const checks: Array<[string, string]> = [
    ['identity/user_accounts', VERIFY.adminId],
    ['identity/user_accounts', VERIFY.financeId],
    ['identity/user_accounts', VERIFY.memberId],
    ['identity/user_accounts', VERIFY.otherAdminId],
    ['identity/credentials', VERIFY.adminId],
    ['identity/credentials', VERIFY.financeId],
    ['identity/credentials', VERIFY.memberId],
    ['identity/credentials', VERIFY.otherAdminId],
    ['identity/user_accounts', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'],
    ['identity/credentials', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'],
    [churchCollection(VERIFY.churchId, 'church_profile'), 'self'],
    [churchCollection(VERIFY.churchId, 'church_settings'), 'self'],
    [churchCollection(VERIFY.otherChurchId, 'church_profile'), 'self'],
    [churchCollection(VERIFY.otherChurchId, 'church_settings'), 'self'],
    ['church_index', VERIFY.churchId],
    ['church_index', VERIFY.otherChurchId],
    ['church_slug_index', VERIFY.churchSlug],
    ['church_slug_index', VERIFY.otherSlug],
    [churchCollection(VERIFY.churchId, 'people'), VERIFY.adminPersonId],
    [churchCollection(VERIFY.churchId, 'people'), VERIFY.financePersonId],
    [churchCollection(VERIFY.churchId, 'people'), VERIFY.memberPersonId],
    [churchCollection(VERIFY.otherChurchId, 'people'), VERIFY.otherPersonId],
    [churchCollection(VERIFY.churchId, 'role_assignments'), '99999999-9999-4999-8999-999999999991'],
    [churchCollection(VERIFY.churchId, 'role_assignments'), '99999999-9999-4999-8999-999999999992'],
    [churchCollection(VERIFY.churchId, 'role_assignments'), '99999999-9999-4999-8999-999999999993'],
    [churchCollection(VERIFY.otherChurchId, 'role_assignments'), '99999999-9999-4999-8999-999999999994'],
  ];
  for (const [collection, id] of checks) {
    const doc = await readDoc(collection, id);
    if (!doc || doc.deletedAt) missing.push(`${collection}/${id}`);
  }
  for (const churchId of [VERIFY.churchId, VERIFY.otherChurchId]) {
    const roles = await queryDocs(churchCollection(churchId, 'roles'), 50);
    const codes = new Set(
      roles.filter((row) => !row.fields.deletedAt).map((row) => String(row.fields.code)),
    );
    for (const code of ['church_administrator', 'finance_officer', 'member']) {
      if (!codes.has(code)) missing.push(`${churchId}/roles/${code}`);
    }
    const types = await queryDocs(churchCollection(churchId, 'event_types'), 20);
    if (types.filter((row) => !row.fields.deletedAt).length === 0) {
      missing.push(`${churchId}/event_types`);
    }
  }
  const operators = await queryDocs('platform/operators', 50);
  if (
    !operators.some(
      (row) =>
        !row.fields.deletedAt &&
        String(row.fields.userAccountId) ===
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    )
  ) {
    missing.push('platform/operators');
  }
  return missing;
}

/** Seed fake verification churches and users. Existing documents stay. */
export async function seedVerificationFixtures(
  actorUserId: string,
  pin: string,
): Promise<void> {
  await ensureChurch({
    churchId: VERIFY.churchId,
    name: 'Twigga Verify Church',
    slug: VERIFY.churchSlug,
    actorUserId,
  });
  await ensureChurch({
    churchId: VERIFY.otherChurchId,
    name: 'Twigga Verify Other Church',
    slug: VERIFY.otherSlug,
    actorUserId,
  });

  const roles = await ensureRoles(VERIFY.churchId, actorUserId);
  const otherRoles = await ensureRoles(VERIFY.otherChurchId, actorUserId);
  const adminRole = roles.church_administrator;
  const financeRole = roles.finance_officer;
  const memberRole = roles.member;
  const otherAdminRole = otherRoles.church_administrator;
  if (!adminRole || !financeRole || !memberRole || !otherAdminRole) {
    throw new Error('Verification church roles are incomplete');
  }

  await ensureChurchUser({
    churchId: VERIFY.churchId,
    actorUserId,
    userAccountId: VERIFY.adminId,
    personId: VERIFY.adminPersonId,
    orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    membershipId: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
    assignmentId: '99999999-9999-4999-8999-999999999991',
    roleId: adminRole,
    scopeType: 'church',
    displayName: 'Verify Admin',
    email: VERIFY.adminEmail,
    phoneE164: VERIFY.adminPhone,
    twoFactorEnabled: true,
    pin,
  });
  await ensureChurchUser({
    churchId: VERIFY.churchId,
    actorUserId,
    userAccountId: VERIFY.financeId,
    personId: VERIFY.financePersonId,
    orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    membershipId: 'ffffffff-ffff-4fff-8fff-fffffffffff2',
    assignmentId: '99999999-9999-4999-8999-999999999992',
    roleId: financeRole,
    scopeType: 'church',
    displayName: 'Verify Finance',
    email: VERIFY.financeEmail,
    phoneE164: VERIFY.financePhone,
    twoFactorEnabled: true,
    pin,
  });
  await ensureChurchUser({
    churchId: VERIFY.churchId,
    actorUserId,
    userAccountId: VERIFY.memberId,
    personId: VERIFY.memberPersonId,
    orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3',
    membershipId: 'ffffffff-ffff-4fff-8fff-fffffffffff3',
    assignmentId: '99999999-9999-4999-8999-999999999993',
    roleId: memberRole,
    scopeType: 'self',
    displayName: 'Verify Member',
    email: VERIFY.memberEmail,
    phoneE164: VERIFY.memberPhone,
    twoFactorEnabled: false,
    pin,
  });
  await ensureChurchUser({
    churchId: VERIFY.otherChurchId,
    actorUserId,
    userAccountId: VERIFY.otherAdminId,
    personId: VERIFY.otherPersonId,
    orgId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4',
    membershipId: 'ffffffff-ffff-4fff-8fff-fffffffffff4',
    assignmentId: '99999999-9999-4999-8999-999999999994',
    roleId: otherAdminRole,
    scopeType: 'church',
    displayName: 'Verify Other Admin',
    email: VERIFY.otherEmail,
    phoneE164: VERIFY.otherPhone,
    twoFactorEnabled: true,
    pin,
  });
}
