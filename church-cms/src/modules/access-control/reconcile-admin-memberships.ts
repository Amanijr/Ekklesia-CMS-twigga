import type { Ctx, PlatformCtx } from '@/platform/auth';
import { isAssignmentEffective } from '@/platform/auth/effective-grants-logic';
import { getDb } from '@/platform/db/client';
import { churchCollection } from '@/platform/db/tenant-docs';
import { writePlatformAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit';
import { twiggaGetDocument, twiggaQueryDocuments } from '@/platform/twigga/document';
import { listChurchIds } from '@/platform/twigga/platform-docs';
import { assertPlatformAdmin } from '@/modules/platform-ops/policies';
import { countMembershipsForPersonTwigga } from '@/modules/membership/repository-twigga';
import { ensureChurchAdminHasMembership } from './ensure-admin-membership';
import {
  evaluateAdminMembershipReconcile,
  summarizeReconcileLines,
  type ReconcileCandidateSnapshot,
  type ReconcileLineResult,
  type ReconcileSummary,
} from './reconcile-admin-membership-candidate';

async function personExistsInChurch(
  churchId: string,
  personId: string,
): Promise<boolean> {
  const fields = await twiggaGetDocument(
    churchCollection(churchId, 'people'),
    personId,
  );
  if (!fields || fields.deletedAt) return false;
  if (String(fields.churchId ?? churchId) !== churchId) return false;
  return true;
}

async function listAdminUserTargets(
  churchId: string,
  now: Date,
): Promise<Map<string, string>> {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'role_assignments'),
    { limit: 500 },
  );
  const byUser = new Map<string, string>();

  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.churchId) !== churchId) continue;
    const userAccountId = String(row.fields.userAccountId);
    const effectiveFrom = new Date(String(row.fields.effectiveFrom));
    const effectiveTo = row.fields.effectiveTo
      ? new Date(String(row.fields.effectiveTo))
      : null;
    if (!isAssignmentEffective(effectiveFrom, effectiveTo, now)) continue;

    const roleFields = await twiggaGetDocument(
      churchCollection(churchId, 'roles'),
      String(row.fields.roleId),
    );
    if (!roleFields || roleFields.deletedAt) continue;
    const code = String(roleFields.code);
    if (code === 'member') continue;

    if (!byUser.has(userAccountId)) {
      byUser.set(userAccountId, code);
    }
  }

  return byUser;
}

async function loadCandidateSnapshot(
  churchId: string,
  userAccountId: string,
  primaryAdminRoleCode: string,
): Promise<ReconcileCandidateSnapshot> {
  const { findActiveOrganisationUserTwigga } = await import(
    './repository-twigga'
  );
  const org = await findActiveOrganisationUserTwigga(churchId, userAccountId);

  let membershipCount = 0;
  let personExists = false;
  const personId = org?.personId ?? null;
  if (personId) {
    const churchCtx: Ctx = {
      actor: { userAccountId },
      churchId,
      requestId: 'reconcile-admin-memberships',
      locale: 'en',
      permissions: new Set(),
    };
    membershipCount = await countMembershipsForPersonTwigga(churchCtx, personId);
    personExists = await personExistsInChurch(churchId, personId);
  }

  return {
    churchId,
    userAccountId,
    hasEffectiveAdminRole: true,
    primaryAdminRoleCode,
    organisationUser: org
      ? {
          churchId,
          personId: org.personId,
          status: org.status,
        }
      : null,
    personExistsInChurch: personExists,
    membershipCount,
  };
}

function churchCtxFromPlatform(
  platformCtx: PlatformCtx,
  churchId: string,
): Ctx {
  return {
    actor: platformCtx.actor,
    churchId,
    requestId: platformCtx.requestId,
    locale: platformCtx.locale,
    permissions: new Set(),
    isPlatformOperator: true,
  };
}

export type ReconcileAdminMembershipsInput = {
  dryRun: boolean;
  /** Limit scan to one church (tenant boundary preserved). */
  churchId?: string;
  reason: string;
};

/**
 * Idempotent backfill: active church admins with a person + organisation user
 * receive a membership row when none exists. Never creates duplicate memberships.
 */
export async function reconcileAdminMemberships(
  platformCtx: PlatformCtx,
  input: ReconcileAdminMembershipsInput,
): Promise<ReconcileSummary> {
  assertPlatformAdmin(platformCtx);

  const now = new Date();
  const churchIds = input.churchId
    ? [input.churchId]
    : await listChurchIds();

  const lines: ReconcileLineResult[] = [];

  for (const churchId of churchIds) {
    const targets = await listAdminUserTargets(churchId, now);
    for (const [userAccountId, primaryAdminRoleCode] of targets) {
      const snapshot = await loadCandidateSnapshot(
        churchId,
        userAccountId,
        primaryAdminRoleCode,
      );
      const evaluated = evaluateAdminMembershipReconcile(snapshot);

      if (evaluated.outcome === 'would_create' && !input.dryRun) {
        const churchCtx = churchCtxFromPlatform(platformCtx, churchId);
        const { created } = await ensureChurchAdminHasMembership(
          churchCtx,
          userAccountId,
          evaluated.roleCode,
        );
        if (created) {
          lines.push({
            outcome: 'created',
            churchId: evaluated.churchId,
            userAccountId: evaluated.userAccountId,
            personId: evaluated.personId,
            roleCode: evaluated.roleCode,
          });
        } else {
          lines.push({
            outcome: 'satisfied',
            churchId: evaluated.churchId,
            userAccountId: evaluated.userAccountId,
            personId: evaluated.personId,
          });
        }
      } else {
        lines.push(evaluated);
      }
    }
  }

  const summary = summarizeReconcileLines(
    lines,
    input.dryRun,
    churchIds.length,
  );

  if (!input.dryRun) {
    const db = getDb();
    await writePlatformAudit(db, platformCtx, {
      action: 'platform.admin_memberships.reconciled',
      entityType: 'membership',
      reason: input.reason,
      metadata: sanitizeAuditMetadata({
        dryRun: false,
        churchesScanned: summary.churchesScanned,
        churchIdFilter: input.churchId ?? null,
        satisfied: summary.satisfied,
        created: summary.created,
        skipped: summary.skipped,
        failed: summary.failed,
        bySkipReason: summary.bySkipReason,
      }),
    });
  }

  return summary;
}

/** CLI / script entry without an HTTP session (uses the same reconcile core). */
export async function reconcileAdminMembershipsAsActor(
  actorUserAccountId: string,
  input: ReconcileAdminMembershipsInput,
): Promise<ReconcileSummary> {
  const platformCtx: PlatformCtx = {
    actor: { userAccountId: actorUserAccountId },
    requestId: `cli-reconcile-${Date.now()}`,
    locale: 'en',
    platformPermissions: new Set(['platform:admin']),
    isPlatformOperator: true,
  };
  return reconcileAdminMemberships(platformCtx, input);
}