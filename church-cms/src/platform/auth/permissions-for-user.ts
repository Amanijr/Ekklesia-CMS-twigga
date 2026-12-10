import type { Db } from '@/platform/db/client';
import * as accessTwigga from '@/modules/access-control/repository-twigga';
import type { AuthScope } from '@/modules/access-control/can';
import {
  addScopeToMap,
  applyAssignmentGrants,
  isAssignmentEffective,
  isDelegationGrantActive,
} from './effective-grants-logic';

/** Effective grants for a user in a church (roles + temporary delegations). */
export type EffectiveGrants = {
  permissions: string[];
  scopesByPermission: Map<string, AuthScope[]>;
  actorHouseholdIds: string[];
};

/** Active organisation_users row for user@church, if any. */
export async function findActiveOrganisationUser(
  db: Db,
  churchId: string,
  userAccountId: string,
) {
  
    return accessTwigga.findActiveOrganisationUserTwigga(
      churchId,
      userAccountId,
    );
}

/**
 * Effective permission codes + per-permission scopes from active role
 * assignments and active organisation delegations.
 */
export async function listEffectiveGrants(
  db: Db,
  churchId: string,
  userAccountId: string,
  personId?: string | null,
): Promise<EffectiveGrants> {
  const now = new Date();
  const scopesByPermission = new Map<string, AuthScope[]>();
  const permissionSet = new Set<string>();

  void db;
  const assignmentRows =
    await accessTwigga.listEffectiveAssignmentRowsTwigga(
      churchId,
      userAccountId,
    );
  const datedAssignments = assignmentRows.filter((r) =>
    isAssignmentEffective(r.effectiveFrom, r.effectiveTo, now),
  );
  const activeAssignments = [];
  for (const row of datedAssignments) {
    if (await accessTwigga.roleIsActiveTwigga(churchId, row.roleId)) {
      activeAssignments.push(row);
    }
  }
  const roleIds = [...new Set(activeAssignments.map((r) => r.roleId))];
  const permsByRole =
    await accessTwigga.listPermissionCodesForRolesTwigga(roleIds);
  const unitIds = [
    ...new Set(
      activeAssignments
        .filter((a) => a.scopeType === 'organisational_unit')
        .map((a) => a.organisationalUnitId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const activeUnitIds = await accessTwigga.listActiveUnitIdsTwigga(
    churchId,
    unitIds,
  );
  for (const assignment of activeAssignments) {
    applyAssignmentGrants({
      codes: permsByRole.get(assignment.roleId) ?? [],
      scopeType: assignment.scopeType,
      organisationalUnitId: assignment.organisationalUnitId,
      activeUnitIds,
      permissionSet,
      scopesByPermission,
    });
  }
  const delegationRows = await accessTwigga.listDelegationGrantRowsTwigga(
    churchId,
    userAccountId,
  );
  for (const row of delegationRows) {
    if (
      !isDelegationGrantActive(
        row.status,
        row.effectiveFrom,
        row.effectiveTo,
        now,
      )
    ) {
      continue;
    }
    const grants = Array.isArray(row.grants) ? row.grants : [];
    for (const raw of grants) {
      if (typeof raw !== 'string' || raw.length === 0) continue;
      permissionSet.add(raw);
      addScopeToMap(scopesByPermission, raw, { type: 'church' });
    }
  }
  const actorHouseholdIds = await accessTwigga.listActorHouseholdIdsTwigga(
    churchId,
    personId,
  );
  return {
    permissions: [...permissionSet],
    scopesByPermission,
    actorHouseholdIds,
  };
}

/** @deprecated Prefer listEffectiveGrants — kept for call sites that only need codes. */
export async function listEffectivePermissionCodes(
  db: Db,
  churchId: string,
  userAccountId: string,
): Promise<string[]> {
  const grants = await listEffectiveGrants(db, churchId, userAccountId);
  return grants.permissions;
}

/** Serialize scopes map for session claims / JSON. */
export function serializeScopesByPermission(
  map: Map<string, AuthScope[]>,
): Record<string, AuthScope[]> {
  const out: Record<string, AuthScope[]> = {};
  for (const [key, value] of map) {
    out[key] = value;
  }
  return out;
}

export function deserializeScopesByPermission(
  raw: Record<string, AuthScope[]> | undefined | null,
): Map<string, AuthScope[]> | undefined {
  if (!raw) return undefined;
  return new Map(Object.entries(raw));
}

/** Church-wide scope map for every permission (platform break-glass). */
export function churchWideScopesForPermissions(
  codes: readonly string[],
): Map<string, AuthScope[]> {
  const map = new Map<string, AuthScope[]>();
  for (const code of codes) {
    map.set(code, [{ type: 'church' }]);
  }
  return map;
}

/** Dev-header helper: treat listed permissions as church-scoped. */
export function grantsFromPermissionList(codes: string[]): EffectiveGrants {
  return {
    permissions: codes,
    scopesByPermission: churchWideScopesForPermissions(codes),
    actorHouseholdIds: [],
  };
}
