type RoleRow = {
  id: string;
  code: string;
  name: string;
};

type AssignmentRow = {
  id: string;
  userAccountId: string;
  roleId: string;
  scopeType: string;
  organisationalUnitId: string | null;
  sourceAppointmentId: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};

export function toRoleResponse(
  row: RoleRow,
  permissionCodes: string[] = [],
) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    permissions: permissionCodes,
  };
}

export function toRoleAssignmentResponse(row: AssignmentRow) {
  return {
    id: row.id,
    userAccountId: row.userAccountId,
    roleId: row.roleId,
    scopeType: row.scopeType,
    organisationalUnitId: row.organisationalUnitId,
    sourceAppointmentId: row.sourceAppointmentId ?? null,
    effectiveFrom: row.effectiveFrom.toISOString(),
    effectiveTo: row.effectiveTo ? row.effectiveTo.toISOString() : null,
  };
}
