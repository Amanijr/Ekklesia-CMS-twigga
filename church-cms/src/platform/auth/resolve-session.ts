import { getDb } from '@/platform/db/client';
import { getEnv } from '@/platform/config';
import { isUsableUserAccountStatus } from './account-status';
import { readDevSession } from './dev-session';
import type { SessionClaims } from './require-ctx';
import { userHasAdminDashboardAccess } from './admin-access';
import {
  churchWideScopesForPermissions,
  findActiveOrganisationUser,
  listEffectiveGrants,
  serializeScopesByPermission,
} from './permissions-for-user';
import { findActivePlatformOperator } from './platform-operator';
import { getSessionBackend } from './session-backend';

/**
 * Resolve SessionClaims for withApiHandler / withPlatformApiHandler.
 * Prefer AUTH_PROVIDER session (Better Auth cookie or Twigga CMS session);
 * fall back to x-dev-* when ALLOW_DEV_AUTH=1.
 *
 * Admin users must complete MFA before a full session exists.
 * Platform operators (ADR-0003) may resolve without an active church.
 */
export async function resolveSessionClaims(
  request: Request,
): Promise<SessionClaims | null> {
  const env = getEnv();

  try {
    const raw = await getSessionBackend().getRawSession(request);
    if (raw) {
      const userAccountId = raw.userAccountId;
      const activeChurchId = raw.activeChurchId;
      const twoFactorEnabled = raw.twoFactorEnabled;

      const db = getDb();
      let accountRow: { status: string; email: string | null } | undefined;
      const { twiggaGetDocument } = await import('@/platform/twigga/document');
      const fields = await twiggaGetDocument(
        'identity/user_accounts',
        userAccountId,
      );
      if (fields && !fields.deletedAt) {
        accountRow = {
          status: String(fields.status ?? 'active'),
          email: typeof fields.email === 'string' ? fields.email : null,
        };
      }
      if (!accountRow || !isUsableUserAccountStatus(accountRow.status)) {
        return null;
      }

      const platformOp = await findActivePlatformOperator(db, userAccountId);
      const isPlatformOperator = platformOp !== null;

      if (!activeChurchId && !isPlatformOperator) {
        return null;
      }

      if (isPlatformOperator && !twoFactorEnabled) {
        return null;
      }

      let personId: string | undefined;
      let permissions: string[] = [];
      let scopesByPermission: SessionClaims['scopesByPermission'];
      let actorHouseholdIds: string[] | undefined;

      if (activeChurchId) {
        const orgUser = await findActiveOrganisationUser(
          db,
          activeChurchId,
          userAccountId,
        );
        if (!orgUser && !isPlatformOperator) {
          return null;
        }
        personId = orgUser?.personId ?? undefined;

        const isAdmin = await userHasAdminDashboardAccess(
          db,
          userAccountId,
          activeChurchId,
        );
        if (isAdmin && !twoFactorEnabled) {
          return null;
        }

        if (orgUser) {
          const grants = await listEffectiveGrants(
            db,
            activeChurchId,
            userAccountId,
            personId,
          );
          permissions = grants.permissions;
          scopesByPermission = serializeScopesByPermission(
            grants.scopesByPermission,
          );
          actorHouseholdIds = grants.actorHouseholdIds;

          const { classifyAppPlaneFromRequest, memberPermissionsOnly } =
            await import('./app-plane');
          if (classifyAppPlaneFromRequest(request) === 'member') {
            const { MEMBER_ROLE_PERMISSIONS } = await import(
              '@/modules/platform-ops/role-bootstrap'
            );
            permissions = memberPermissionsOnly(
              permissions,
              MEMBER_ROLE_PERMISSIONS,
            );
          }
        }

        // Controlled support enter-tenant: require an active support session.
        // Default accessLevel=read is diagnostic-only (no writes/finance/Restricted).
        if (isPlatformOperator) {
          const { findActiveSupportSession } = await import(
            '@/modules/platform-ops/support-repository'
          );
          const { churchPermissionsForSupportAccess } = await import(
            '@/modules/platform-ops/support-access'
          );
          const support = await findActiveSupportSession(
            db,
            userAccountId,
            activeChurchId,
          );
          if (support) {
            const level =
              support.accessLevel === 'interactive' ? 'interactive' : 'read';
            const supportPerms = churchPermissionsForSupportAccess(level);
            permissions = [...supportPerms];
            scopesByPermission = serializeScopesByPermission(
              churchWideScopesForPermissions(supportPerms),
            );
          } else if (!orgUser) {
            // Stale activeChurchId without a live support session: no church perms.
            permissions = [];
            scopesByPermission = undefined;
          }
          // If orgUser exists without support session, keep their own grants only.
        }
      }

      return {
        userAccountId,
        activeChurchId,
        personId,
        email: accountRow.email ?? undefined,
        permissions,
        scopesByPermission,
        actorHouseholdIds,
        isPlatformOperator: isPlatformOperator || undefined,
        platformPermissions: platformOp?.permissions,
      };
    }
  } catch {
    // Auth not configured / DB down — allow dev headers below in non-prod.
  }

  if (env.ALLOW_DEV_AUTH === '1') {
    return readDevSession(request);
  }

  return null;
}
