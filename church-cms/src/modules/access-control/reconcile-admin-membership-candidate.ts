import { shouldCreateAdminMembership } from './ensure-admin-membership';

export type ReconcileSkipReason =
  | 'not_church_admin'
  | 'no_organisation_user'
  | 'organisation_user_inactive'
  | 'tenant_mismatch'
  | 'no_person_id'
  | 'person_not_found'
  | 'member_role_only';

export type ReconcileFailureReason = 'membership_conflict';

export type ReconcileCandidateSnapshot = {
  churchId: string;
  userAccountId: string;
  /** At least one effective role assignment with code !== member. */
  hasEffectiveAdminRole: boolean;
  /** Primary non-member role code used when creating membership. */
  primaryAdminRoleCode: string | null;
  organisationUser: {
    churchId: string;
    personId: string | null;
    status: string;
  } | null;
  personExistsInChurch: boolean;
  /** Non-deleted membership rows for this person in this church. */
  membershipCount: number;
};

export type ReconcileLineResult =
  | { outcome: 'satisfied'; churchId: string; userAccountId: string; personId: string }
  | {
      outcome: 'skipped';
      churchId: string;
      userAccountId: string;
      reason: ReconcileSkipReason;
    }
  | {
      outcome: 'failed';
      churchId: string;
      userAccountId: string;
      reason: ReconcileFailureReason;
      personId?: string;
    }
  | {
      outcome: 'would_create';
      churchId: string;
      userAccountId: string;
      personId: string;
      roleCode: string;
    }
  | {
      outcome: 'created';
      churchId: string;
      userAccountId: string;
      personId: string;
      roleCode: string;
    };

export function evaluateAdminMembershipReconcile(
  snapshot: ReconcileCandidateSnapshot,
): ReconcileLineResult {
  const { churchId, userAccountId } = snapshot;

  if (!snapshot.hasEffectiveAdminRole || !snapshot.primaryAdminRoleCode) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'not_church_admin',
    };
  }

  const org = snapshot.organisationUser;
  if (!org) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'no_organisation_user',
    };
  }

  if (org.status !== 'active') {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'organisation_user_inactive',
    };
  }

  if (org.churchId !== churchId) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'tenant_mismatch',
    };
  }

  const personId = org.personId;
  if (!personId) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'no_person_id',
    };
  }

  if (!snapshot.personExistsInChurch) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'person_not_found',
    };
  }

  if (snapshot.membershipCount > 1) {
    return {
      outcome: 'failed',
      churchId,
      userAccountId,
      reason: 'membership_conflict',
      personId,
    };
  }

  if (snapshot.membershipCount === 1) {
    return {
      outcome: 'satisfied',
      churchId,
      userAccountId,
      personId,
    };
  }

  const roleCode = snapshot.primaryAdminRoleCode;
  if (
    !shouldCreateAdminMembership({
      roleCode,
      personId,
      hasExistingMembership: false,
    })
  ) {
    return {
      outcome: 'skipped',
      churchId,
      userAccountId,
      reason: 'member_role_only',
    };
  }

  return {
    outcome: 'would_create',
    churchId,
    userAccountId,
    personId,
    roleCode,
  };
}

export type ReconcileSummary = {
  dryRun: boolean;
  churchesScanned: number;
  candidates: number;
  satisfied: number;
  wouldCreate: number;
  created: number;
  skipped: number;
  failed: number;
  bySkipReason: Partial<Record<ReconcileSkipReason, number>>;
  lines: ReconcileLineResult[];
};

export function summarizeReconcileLines(
  lines: ReconcileLineResult[],
  dryRun: boolean,
  churchesScanned: number,
): ReconcileSummary {
  const bySkipReason: Partial<Record<ReconcileSkipReason, number>> = {};
  let satisfied = 0;
  let wouldCreate = 0;
  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (const line of lines) {
    switch (line.outcome) {
      case 'satisfied':
        satisfied += 1;
        break;
      case 'would_create':
        wouldCreate += 1;
        break;
      case 'created':
        created += 1;
        break;
      case 'skipped':
        skipped += 1;
        bySkipReason[line.reason] = (bySkipReason[line.reason] ?? 0) + 1;
        break;
      case 'failed':
        failed += 1;
        break;
      default:
        break;
    }
  }

  return {
    dryRun,
    churchesScanned,
    candidates: lines.length,
    satisfied,
    wouldCreate,
    created,
    skipped,
    failed,
    bySkipReason,
    lines,
  };
}