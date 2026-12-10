import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';
import type { CreateRoleAssignmentBody, ListRoleAssignmentsQuery } from './schemas';

export async function listRoles(db: Db, ctx: Ctx) {
  
    return twigga.listRolesTwigga(ctx);
}

export async function getRoleById(db: Db, ctx: Ctx, roleId: string) {
  
    return twigga.getRoleByIdTwigga(ctx, roleId);
}

export async function listPermissionCodesForRoles(db: Db, roleIds: string[]) {
  
    return twigga.listPermissionCodesForRolesTwigga(roleIds);
}

export async function getOrganisationUser(
  db: Db,
  ctx: Ctx,
  userAccountId: string,
) {
  
    return twigga.getOrganisationUserTwigga(ctx, userAccountId);
}

/** Active organisation users for role-assign pickers (no raw UUID entry). */
export async function listOrganisationUsers(db: Db, ctx: Ctx) {
  
    return twigga.listOrganisationUsersTwigga(ctx);
}

export async function getUserAccount(db: Db, userAccountId: string) {
  
    return twigga.getUserAccountTwigga(userAccountId);
}

export async function listActiveAssignmentsForUser(
  db: Db,
  ctx: Ctx,
  userAccountId: string,
) {
  
    return twigga.listActiveAssignmentsForUserTwigga(ctx, userAccountId);
}

/** Active assignments scoped to a unit (for deactivate/reparent review). */
export async function listActiveAssignmentsForUnit(
  db: Db,
  ctx: Ctx,
  organisationalUnitId: string,
) {
  
    return twigga.listActiveAssignmentsForUnitTwigga(ctx, organisationalUnitId);
}

/** Assignments linked to an appointment, or same person+unit heuristic. */
export async function listAssignmentsRelatedToAppointment(
  db: Db,
  ctx: Ctx,
  input: {
    appointmentId: string;
    userAccountId: string | null;
    organisationalUnitId: string | null;
  },
) {
  
    return twigga.listAssignmentsRelatedToAppointmentTwigga(ctx, input);
}

export async function listRoleAssignments(
  db: Db,
  ctx: Ctx,
  query: ListRoleAssignmentsQuery,
) {
  
    return twigga.listRoleAssignmentsTwigga(ctx, query);
}

export async function getRoleAssignmentById(
  db: Db,
  ctx: Ctx,
  assignmentId: string,
) {
  
    return twigga.getRoleAssignmentByIdTwigga(ctx, assignmentId);
}

export async function insertRoleAssignment(
  db: Db,
  ctx: Ctx,
  body: CreateRoleAssignmentBody,
) {
  
    return twigga.insertRoleAssignmentTwigga(ctx, body);
}

export async function revokeRoleAssignment(
  db: Db,
  ctx: Ctx,
  assignmentId: string,
) {
  
    await twigga.revokeRoleAssignmentTwigga(ctx, assignmentId);
    return;
}

/**
 * Count other active church-scoped assignments whose role includes roles:assign,
 * excluding `exceptAssignmentId`.
 */
export async function countActiveChurchRolesAssignHolders(
  db: Db,
  ctx: Ctx,
  exceptAssignmentId: string,
): Promise<number> {
  
    return twigga.countActiveChurchRolesAssignHoldersTwigga(
      ctx,
      exceptAssignmentId,
    );
}

export async function listAllPermissions(db: Db) {
  
    return twigga.listAllPermissionsTwigga();
}

export async function getPermissionsByCodes(db: Db, codes: string[]) {
  
    return twigga.getPermissionsByCodesTwigga(codes);
}

export async function insertRole(
  db: Db,
  ctx: Ctx,
  input: { code: string; name: string },
) {
  
    return twigga.insertRoleTwigga(ctx, input);
}

export async function updateRoleRow(
  db: Db,
  ctx: Ctx,
  roleId: string,
  input: { name?: string },
) {
  
    await twigga.updateRoleRowTwigga(ctx, roleId, input);
    return;
}

export async function deactivateRoleRow(db: Db, ctx: Ctx, roleId: string) {
  
    await twigga.deactivateRoleRowTwigga(ctx, roleId);
    return;
}

export async function replaceRolePermissions(
  db: Db,
  roleId: string,
  permissionIds: string[],
) {
  
    await twigga.replaceRolePermissionsTwigga(roleId, permissionIds);
    return;
}

export async function getRoleByCode(db: Db, ctx: Ctx, code: string) {
  
    return twigga.getRoleByCodeTwigga(ctx, code);
}
