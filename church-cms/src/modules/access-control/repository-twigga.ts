import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { PERMISSION_CATALOGUE } from './permission-catalogue';
import type { CreateRoleAssignmentBody, ListRoleAssignmentsQuery } from './schemas';

const ROLES = 'roles';
const ASSIGNMENTS = 'role_assignments';
const ROLE_INDEX = 'role_index';
const PERMISSIONS = 'catalog/permissions';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function rolesPath(churchId: string): string {
  return churchCollection(churchId, ROLES);
}

function assignmentsPath(churchId: string): string {
  return churchCollection(churchId, ASSIGNMENTS);
}

function permissionCodesOf(fields: Record<string, unknown>): string[] {
  if (!Array.isArray(fields.permissionCodes)) return [];
  return fields.permissionCodes.filter((c): c is string => typeof c === 'string');
}

function roleRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    code: String(fields.code),
    name: String(fields.name),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
    permissionCodes: permissionCodesOf(fields),
  };
}

function assignmentRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    userAccountId: String(fields.userAccountId),
    roleId: String(fields.roleId),
    scopeType: String(fields.scopeType ?? 'church'),
    organisationalUnitId: asString(fields.organisationalUnitId),
    sourceAppointmentId: asString(fields.sourceAppointmentId),
    effectiveFrom: new Date(String(fields.effectiveFrom)),
    effectiveTo: fields.effectiveTo ? new Date(String(fields.effectiveTo)) : null,
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

async function loadRole(churchId: string, roleId: string) {
  const fields = await twiggaGetDocument(rolesPath(churchId), roleId);
  if (!fields || fields.deletedAt) return null;
  return fields;
}

async function churchIdForRole(roleId: string): Promise<string | null> {
  const indexed = await twiggaGetDocument(ROLE_INDEX, roleId);
  if (!indexed || indexed.deletedAt) return null;
  return asString(indexed.churchId);
}

export async function listRolesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(rolesPath(ctx.churchId), {
    limit: 200,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return roleRow(r.fields);
    })
    .filter((r) => !r.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRoleByIdTwigga(ctx: Ctx, roleId: string) {
  const fields = await loadRole(ctx.churchId, roleId);
  if (!fields) return null;
  assertTenantDoc(ctx, fields);
  return roleRow(fields);
}

export async function listPermissionCodesForRolesTwigga(roleIds: string[]) {
  const unique = [...new Set(roleIds.filter(Boolean))];
  const pairs = await mapWithConcurrency(unique, async (roleId) => {
    const churchId = await churchIdForRole(roleId);
    if (!churchId) return { roleId, codes: [] as string[] };
    const fields = await loadRole(churchId, roleId);
    const codes = fields ? permissionCodesOf(fields).slice().sort() : [];
    return { roleId, codes };
  });
  const map = new Map<string, string[]>();
  for (const row of pairs) map.set(row.roleId, row.codes);
  return map;
}

export async function getOrganisationUserTwigga(
  ctx: Ctx,
  userAccountId: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'organisation_users'),
    {
      filters: [{ fieldPath: 'userAccountId', op: '==', value: userAccountId }],
      limit: 10,
    },
  );
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.status ?? 'active') === 'active' &&
      String(r.fields.userAccountId ?? '') === userAccountId,
  );
  if (!match) return null;
  assertTenantDoc(ctx, match.fields);
  return {
    id: String(match.fields.id),
    churchId: String(match.fields.churchId),
    userAccountId: String(match.fields.userAccountId),
    personId: asString(match.fields.personId),
    status: String(match.fields.status ?? 'active'),
    createdAt: new Date(String(match.fields.createdAt ?? Date.now())),
    updatedAt: new Date(String(match.fields.updatedAt ?? Date.now())),
    createdBy: asString(match.fields.createdBy),
    updatedBy: asString(match.fields.updatedBy),
    deletedAt: match.fields.deletedAt
      ? new Date(String(match.fields.deletedAt))
      : null,
  };
}

export async function listOrganisationUsersTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'organisation_users'),
    { limit: 500 },
  );
  const out: Array<{
    id: string;
    userAccountId: string;
    personId: string | null;
    status: string;
    displayName: string | null;
    email: string | null;
    phoneE164: string | null;
  }> = [];
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.status ?? 'active') !== 'active') continue;
    assertTenantDoc(ctx, row.fields);
    const personId = asString(row.fields.personId);
    const userAccountId = String(row.fields.userAccountId);
    const person = personId
      ? await twiggaGetDocument(
          churchCollection(ctx.churchId, 'people'),
          personId,
        )
      : null;
    const account = await twiggaGetDocument(
      'identity/user_accounts',
      userAccountId,
    );
    if (account?.deletedAt) continue;
    out.push({
      id: String(row.fields.id),
      userAccountId,
      personId,
      status: String(row.fields.status ?? 'active'),
      displayName: person ? asString(person.displayName) : asString(row.fields.displayName),
      email: asString(account?.email) ?? asString(row.fields.email),
      phoneE164: asString(account?.phoneE164) ?? asString(row.fields.phoneE164),
    });
  }
  out.sort((a, b) => {
    const n = (a.displayName ?? '').localeCompare(b.displayName ?? '');
    if (n !== 0) return n;
    return (a.email ?? '').localeCompare(b.email ?? '');
  });
  return out;
}

export async function getUserAccountTwigga(userAccountId: string) {
  const fields = await twiggaGetDocument('identity/user_accounts', userAccountId);
  if (!fields || fields.deletedAt) return null;
  return {
    id: String(fields.id ?? userAccountId),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    status: String(fields.status ?? 'active'),
    preferredLocale: asString(fields.preferredLocale),
    createdAt: new Date(String(fields.createdAt ?? Date.now())),
    updatedAt: new Date(String(fields.updatedAt ?? Date.now())),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

async function loadAssignments(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(assignmentsPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return { fields: r.fields, row: assignmentRow(r.fields) };
    })
    .filter((r) => !r.row.deletedAt);
}

function isActive(row: { effectiveFrom: Date; effectiveTo: Date | null }, now: Date) {
  return row.effectiveFrom <= now && (row.effectiveTo === null || row.effectiveTo > now);
}

async function joinedAssignment(ctx: Ctx, row: ReturnType<typeof assignmentRow>) {
  const roleFields = await loadRole(ctx.churchId, row.roleId);
  if (!roleFields) return null;
  const role = roleRow(roleFields);
  if (role.deletedAt) return null;
  return {
    assignmentId: row.id,
    userAccountId: row.userAccountId,
    roleId: role.id,
    roleCode: role.code,
    roleName: role.name,
    scopeType: row.scopeType,
    organisationalUnitId: row.organisationalUnitId,
    sourceAppointmentId: row.sourceAppointmentId,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
  };
}

export async function listActiveAssignmentsForUserTwigga(
  ctx: Ctx,
  userAccountId: string,
) {
  const now = new Date();
  const rows = (await loadAssignments(ctx)).filter(
    (r) => r.row.userAccountId === userAccountId && isActive(r.row, now),
  );
  const out = [];
  for (const item of rows) {
    const joined = await joinedAssignment(ctx, item.row);
    if (joined) out.push(joined);
  }
  out.sort((a, b) => a.roleName.localeCompare(b.roleName));
  return out;
}

export async function listActiveAssignmentsForUnitTwigga(
  ctx: Ctx,
  organisationalUnitId: string,
) {
  const now = new Date();
  const rows = (await loadAssignments(ctx)).filter(
    (r) =>
      r.row.organisationalUnitId === organisationalUnitId &&
      r.row.scopeType === 'organisational_unit' &&
      isActive(r.row, now),
  );
  const out = [];
  for (const item of rows) {
    const joined = await joinedAssignment(ctx, item.row);
    if (joined) out.push(joined);
  }
  return out;
}

export async function listAssignmentsRelatedToAppointmentTwigga(
  ctx: Ctx,
  input: {
    appointmentId: string;
    userAccountId: string | null;
    organisationalUnitId: string | null;
  },
) {
  const now = new Date();
  const all = await loadAssignments(ctx);
  const byId = new Map<string, NonNullable<Awaited<ReturnType<typeof joinedAssignment>>>>();
  for (const item of all) {
    if (!isActive(item.row, now)) continue;
    const matchesSource = item.row.sourceAppointmentId === input.appointmentId;
    const matchesHeuristic =
      Boolean(input.userAccountId && input.organisationalUnitId) &&
      item.row.userAccountId === input.userAccountId &&
      item.row.organisationalUnitId === input.organisationalUnitId &&
      item.row.scopeType === 'organisational_unit';
    if (!matchesSource && !matchesHeuristic) continue;
    const joined = await joinedAssignment(ctx, item.row);
    if (joined) byId.set(joined.assignmentId, joined);
  }
  return [...byId.values()];
}

export async function listRoleAssignmentsTwigga(
  ctx: Ctx,
  query: ListRoleAssignmentsQuery,
) {
  let rows = (await loadAssignments(ctx)).map((r) => r.row);
  if (query.userAccountId) {
    rows = rows.filter((r) => r.userAccountId === query.userAccountId);
  }
  if (query.roleId) {
    rows = rows.filter((r) => r.roleId === query.roleId);
  }
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return rows.slice(0, query.limit);
}

export async function getRoleAssignmentByIdTwigga(ctx: Ctx, assignmentId: string) {
  const fields = await twiggaGetDocument(
    assignmentsPath(ctx.churchId),
    assignmentId,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return assignmentRow(fields);
}

export async function insertRoleAssignmentTwigga(
  ctx: Ctx,
  body: CreateRoleAssignmentBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(assignmentsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    userAccountId: body.userAccountId,
    roleId: body.roleId,
    scopeType: body.scopeType,
    organisationalUnitId: body.organisationalUnitId ?? null,
    sourceAppointmentId: body.sourceAppointmentId ?? null,
    effectiveFrom: body.effectiveFrom
      ? new Date(body.effectiveFrom).toISOString()
      : now,
    effectiveTo: body.effectiveTo
      ? new Date(body.effectiveTo).toISOString()
      : null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function revokeRoleAssignmentTwigga(
  ctx: Ctx,
  assignmentId: string,
) {
  const current = await getRoleAssignmentByIdTwigga(ctx, assignmentId);
  if (!current) return;
  const fields = await twiggaGetDocument(
    assignmentsPath(ctx.churchId),
    assignmentId,
  );
  if (!fields) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(assignmentsPath(ctx.churchId), assignmentId, {
    ...fields,
    effectiveTo: now,
    deletedAt: now,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
}

export async function countActiveChurchRolesAssignHoldersTwigga(
  ctx: Ctx,
  exceptAssignmentId: string,
): Promise<number> {
  const now = new Date();
  const active = (await loadAssignments(ctx)).filter(
    (r) =>
      r.row.scopeType === 'church' &&
      r.row.id !== exceptAssignmentId &&
      isActive(r.row, now),
  );
  if (active.length === 0) return 0;
  const permMap = await listPermissionCodesForRolesTwigga(
    active.map((r) => r.row.roleId),
  );
  return active.filter((r) =>
    (permMap.get(r.row.roleId) ?? []).includes('roles:assign'),
  ).length;
}

export async function listAllPermissionsTwigga() {
  const rows = await twiggaQueryDocuments(PERMISSIONS, { limit: 500 });
  if (rows.length === 0) {
    return PERMISSION_CATALOGUE.map((p) => ({
      id: p.code,
      code: p.code,
      description: p.description,
      module: p.module,
      sensitivity: p.sensitivity,
    })).sort((a, b) => a.code.localeCompare(b.code));
  }
  return rows
    .map((r) => ({
      id: String(r.fields.id ?? r.fields.code ?? r.id),
      code: String(r.fields.code ?? r.id),
      description: asString(r.fields.description),
      module: asString(r.fields.module),
      sensitivity: asString(r.fields.sensitivity),
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export async function getPermissionsByCodesTwigga(codes: string[]) {
  if (codes.length === 0) return [];
  const all = await listAllPermissionsTwigga();
  const wanted = new Set(codes);
  return all.filter((p) => wanted.has(p.code));
}

export async function insertRoleTwigga(
  ctx: Ctx,
  input: { code: string; name: string },
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(rolesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    code: input.code,
    name: input.name,
    permissionCodes: [],
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  await twiggaSetDocument(ROLE_INDEX, id, {
    id,
    churchId: ctx.churchId,
    deletedAt: null,
    updatedAt: now,
  });
  return id;
}

export async function updateRoleRowTwigga(
  ctx: Ctx,
  roleId: string,
  input: { name?: string },
) {
  const current = await loadRole(ctx.churchId, roleId);
  if (!current) return;
  assertTenantDoc(ctx, current);
  await twiggaSetDocument(rolesPath(ctx.churchId), roleId, {
    ...current,
    ...(input.name !== undefined ? { name: input.name } : {}),
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date().toISOString(),
  });
}

export async function deactivateRoleRowTwigga(ctx: Ctx, roleId: string) {
  const current = await twiggaGetDocument(rolesPath(ctx.churchId), roleId);
  if (!current) return;
  assertTenantDoc(ctx, current);
  const now = new Date().toISOString();
  await twiggaSetDocument(rolesPath(ctx.churchId), roleId, {
    ...current,
    deletedAt: now,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
  await twiggaSetDocument(ROLE_INDEX, roleId, {
    id: roleId,
    churchId: ctx.churchId,
    deletedAt: now,
    updatedAt: now,
  });
}

export async function replaceRolePermissionsTwigga(
  roleId: string,
  permissionIds: string[],
) {
  const churchId = await churchIdForRole(roleId);
  if (!churchId) return;
  const current = await loadRole(churchId, roleId);
  if (!current) return;
  const catalogue = await listAllPermissionsTwigga();
  const byId = new Map(catalogue.map((p) => [p.id, p.code]));
  const byCode = new Map(catalogue.map((p) => [p.code, p.code]));
  const codes = permissionIds
    .map((id) => byId.get(id) ?? byCode.get(id) ?? null)
    .filter((c): c is string => Boolean(c));
  await twiggaSetDocument(rolesPath(churchId), roleId, {
    ...current,
    permissionCodes: [...new Set(codes)].sort(),
    updatedAt: new Date().toISOString(),
  });
}

export async function getRoleByCodeTwigga(ctx: Ctx, code: string) {
  const rows = await twiggaQueryDocuments(rolesPath(ctx.churchId), {
    filters: [{ fieldPath: 'code', op: '==', value: code }],
    limit: 10,
  });
  const match = rows.find((r) => !r.fields.deletedAt);
  if (!match) return null;
  assertTenantDoc(ctx, match.fields);
  return roleRow(match.fields);
}

export async function findActiveOrganisationUserTwigga(
  churchId: string,
  userAccountId: string,
) {
  let cursor: string | undefined;
  do {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'organisation_users'),
      {
        filters: [{ fieldPath: 'userAccountId', op: '==', value: userAccountId }],
        limit: 10,
        startAfterDocId: cursor,
      },
    );
    const match = rows.find(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.status ?? 'active') === 'active' &&
        String(r.fields.churchId) === churchId &&
        String(r.fields.userAccountId ?? '') === userAccountId,
    );
    if (match) {
      return {
        id: String(match.fields.id),
        personId: asString(match.fields.personId),
        status: String(match.fields.status ?? 'active'),
      };
    }
    const nextCursor = rows.at(-1)?.id;
    if (rows.length < 10 || !nextCursor || nextCursor === cursor) return null;
    cursor = nextCursor;
  } while (cursor);
  return null;
}

export async function listActorHouseholdIdsTwigga(
  churchId: string,
  personId: string | null | undefined,
): Promise<string[]> {
  if (!personId) return [];
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'households'),
    { limit: 500 },
  );
  const ids: string[] = [];
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    const members = Array.isArray(row.fields.members) ? row.fields.members : [];
    const hit = members.some((m) => {
      if (!m || typeof m !== 'object') return false;
      const member = m as Record<string, unknown>;
      return !member.deletedAt && String(member.personId) === personId;
    });
    if (hit) ids.push(String(row.fields.id));
  }
  return ids;
}

export async function listEffectiveAssignmentRowsTwigga(
  churchId: string,
  userAccountId: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, ASSIGNMENTS),
    { limit: 500 },
  );
  return rows
    .filter((r) => !r.fields.deletedAt)
    .filter((r) => String(r.fields.userAccountId) === userAccountId)
    .map((r) => ({
      roleId: String(r.fields.roleId),
      scopeType: String(r.fields.scopeType ?? 'church'),
      organisationalUnitId: asString(r.fields.organisationalUnitId),
      effectiveFrom: new Date(String(r.fields.effectiveFrom)),
      effectiveTo: r.fields.effectiveTo
        ? new Date(String(r.fields.effectiveTo))
        : null,
    }));
}

export async function listActiveUnitIdsTwigga(
  churchId: string,
  unitIds: string[],
) {
  const unique = [...new Set(unitIds.filter(Boolean))];
  const rows = await mapWithConcurrency(unique, (unitId) =>
    twiggaGetDocument(
      churchCollection(churchId, 'organisational_units'),
      unitId,
    ),
  );
  const active = new Set<string>();
  unique.forEach((unitId, i) => {
    const fields = rows[i];
    if (!fields || fields.deletedAt) return;
    if (String(fields.status) === 'active') active.add(unitId);
  });
  return active;
}

export async function listDelegationGrantRowsTwigga(
  churchId: string,
  userAccountId: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'delegations'),
    { limit: 200 },
  );
  return rows
    .filter((r) => !r.fields.deletedAt)
    .filter((r) => String(r.fields.delegateUserId) === userAccountId)
    .map((r) => ({
      grants: r.fields.grants,
      effectiveFrom: new Date(String(r.fields.effectiveFrom)),
      effectiveTo: r.fields.effectiveTo
        ? new Date(String(r.fields.effectiveTo))
        : null,
      status: String(r.fields.status ?? 'active'),
    }));
}

export async function roleIsActiveTwigga(churchId: string, roleId: string) {
  const fields = await loadRole(churchId, roleId);
  return Boolean(fields);
}
