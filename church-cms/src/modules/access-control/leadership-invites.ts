import { randomInt } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import { provisionCredentialAccount } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { conflict, validationFailed } from '@/platform/errors';
import { DEFAULT_CHURCH_ROLES } from '@/modules/platform-ops/role-bootstrap';
import { assertCanAssignRoles } from './policies';
import type { InviteLeadershipBody } from './schemas';

function generatePin(): string {
  return String(randomInt(100000, 999999));
}

/** Church admin invites a leadership account with PIN (shown once). */
export async function inviteLeadership(ctx: Ctx, body: InviteLeadershipBody) {
  assertCanAssignRoles(ctx);
  
    return inviteLeadershipTwigga(ctx, body);
}

async function inviteLeadershipTwigga(ctx: Ctx, body: InviteLeadershipBody) {
  const db = getDb();
  const email = body.email.trim().toLowerCase();
  const phone = body.phoneE164?.trim() || null;
  const pin = body.pin ?? generatePin();

  const {
    identityAccountExistsByEmailTwigga,
    identityAccountExistsByPhoneTwigga,
    upsertIdentityAccountTwigga,
    upsertOrganisationUserTwigga,
  } = await import('@/modules/people/organisation-users-twigga');

  if (await identityAccountExistsByEmailTwigga(email)) {
    throw conflict('An account with this email already exists.');
  }
  if (phone && (await identityAccountExistsByPhoneTwigga(phone))) {
    throw conflict('An account with this phone already exists.');
  }

  const {
    getRoleByCode,
    insertRole,
    getPermissionsByCodes,
    replaceRolePermissions,
    insertRoleAssignment,
  } = await import('./repository');

  const existingRole = await getRoleByCode(db, ctx, body.roleCode);
  let role: { id: string; code: string; name: string } | null = existingRole
    ? { id: existingRole.id, code: existingRole.code, name: existingRole.name }
    : null;
  if (!role) {
    const def = DEFAULT_CHURCH_ROLES.find((r) => r.code === body.roleCode);
    if (!def) {
      throw validationFailed([
        {
          field: 'roleCode',
          code: 'unsupported',
          message: `Role ${body.roleCode} is not available for invite.`,
        },
      ]);
    }
    const roleId = await insertRole(db, ctx, { code: def.code, name: def.name });
    const permissionRows = await getPermissionsByCodes(db, [...def.permissions]);
    await replaceRolePermissions(
      db,
      roleId,
      permissionRows.map((p) => p.id),
    );
    role = { id: roleId, code: def.code, name: def.name };
  }

  const { insertPerson } = await import('@/modules/people/repository');
  const { insertMembership } = await import(
    '@/modules/membership/repository'
  );

  const userAccountId = newId();
  const personId = await insertPerson(db, ctx, {
    displayName: body.displayName.trim(),
    fullName: body.displayName.trim(),
    preferredLocale: body.preferredLocale,
    directoryOptIn: false,
    email,
    phoneE164: phone ?? undefined,
  });

  await upsertIdentityAccountTwigga({
    userAccountId,
    email,
    phoneE164: phone,
    status: 'active',
    preferredLocale: body.preferredLocale,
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
    roleId: role.id,
    scopeType: 'church',
  });

  await provisionCredentialAccount(db, {
    userAccountId,
    displayName: body.displayName.trim(),
    email,
    phoneE164: phone,
    pin,
    twoFactorEnabled: true,
  });

  await writeAudit(db, ctx, {
    action: 'leadership.invited',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({
      roleCode: role.code,
      email,
      personId,
    }),
  });

  return {
    userAccountId,
    personId,
    email,
    phoneE164: phone,
    roleCode: role.code,
    roleName: role.name,
    initialPin: pin,
  };
}
