import { normalizeTanzaniaPhoneE164 } from '@/platform/phone';
import {
  classifyAppPlane,
  type AppPlane,
} from '@/platform/auth/app-plane';
import { apiFetch } from './api-fetch';

/**
 * Slim `/api/v1/auth/me` fields used for post-login routing.
 * Matches the backend DTO without importing admin `_lib` into auth pages.
 */
interface AuthMeForRedirect {
  mfaRequired?: boolean;
  permissions?: ReadonlyArray<string>;
  roles?: ReadonlyArray<{ code: string }>;
  isPlatformOperator?: boolean;
  user?: { isPlatformOperator?: boolean };
  church?: { id?: string } | null;
  organisationUser?: {
    onboardingCompleted?: boolean;
  } | null;
}

function isPlatformOperatorSession(me: AuthMeForRedirect): boolean {
  return me.user?.isPlatformOperator === true || me.isPlatformOperator === true;
}

async function signedInPlatformOperator(): Promise<boolean> {
  try {
    await apiFetch('/api/v1/platform/me', { skipDevAuth: true });
    return true;
  } catch {
    return false;
  }
}

/** Permissions that indicate admin dashboard access (not role titles). */
const ADMIN_HINT_PERMISSIONS = [
  'roles:assign',
  'roles:read',
  'church:update',
  'people:create',
  'memberships:approve',
  'funds:write',
  'journals:draft',
  'events:write',
  'units:write',
  'exports:run',
  'imports:run',
  'audit:read',
] as const;

/**
 * Normalize phone for Tanzania pilot forms.
 * Accepts local `07…` and returns E.164 `+255…` (falls back to stripped input).
 */
export function normalizePhoneE164(raw: string): string {
  return normalizeTanzaniaPhoneE164(raw) ?? raw.trim().replace(/[\s()-]/g, '');
}

/**
 * Only allow same-origin relative paths (blocks open redirects).
 */
export function sanitizeAppRedirect(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('://')) {
    return null;
  }
  if (value.includes('\\') || value.includes('\n') || value.includes('\r')) {
    return null;
  }
  return value;
}

/**
 * Whether this account belongs in the church admin shell.
 * Mirrors `userHasAdminDashboardAccess`: any active role whose code is not `member`.
 * Permission hints are a fallback only when role rows are missing (dev headers).
 */
export function hasAdminShellAccess(me: AuthMeForRedirect): boolean {
  const roles = me.roles ?? [];
  if (roles.length > 0) {
    // Explicit member-only assignment must never enter the admin shell,
    // even if some *:read permissions overlap with admin nav gates.
    return roles.some((r) => r.code && r.code !== 'member');
  }
  if (isPlatformOperatorSession(me) && !(me.organisationUser || me.church)) {
    return false;
  }
  if (me.mfaRequired) return true;
  const perms = new Set(me.permissions ?? []);
  return ADMIN_HINT_PERMISSIONS.some((code) => perms.has(code));
}

function hasChurchMembership(me: AuthMeForRedirect): boolean {
  return Boolean(me.organisationUser || me.church);
}

function currentAppPlane(): AppPlane {
  if (typeof window === 'undefined') return 'unrestricted';
  return classifyAppPlane(window.location.hostname);
}

function memberFallbackPath(me: AuthMeForRedirect): string {
  if (me.organisationUser && me.organisationUser.onboardingCompleted !== true) {
    return '/onboarding';
  }
  return '/home';
}

/**
 * After PIN (or MFA) succeeds, pick where to send the user on this host.
 *
 * Plane hosts never send the user into an app they are not authorized for.
 * Platform operator status does not grant church admin.
 */
export async function resolvePostAuthPath(
  requestedRedirect?: string | null,
  plane: AppPlane = currentAppPlane(),
): Promise<string> {
  const safe = sanitizeAppRedirect(requestedRedirect);

  try {
    const me = await apiFetch<AuthMeForRedirect>('/api/v1/auth/me', {
      skipDevAuth: true,
    });
    const operator =
      isPlatformOperatorSession(me) || (await signedInPlatformOperator());
    const churchAdmin = hasAdminShellAccess(me);
    const membership = hasChurchMembership(me);

    if (plane === 'member') {
      if (membership) {
        if (
          safe &&
          !safe.startsWith('/admin') &&
          !safe.startsWith('/platform')
        ) {
          return safe;
        }
        return memberFallbackPath(me);
      }
      if (operator) return '/access-denied?reason=no_membership';
      return '/access-denied';
    }

    if (plane === 'church_admin') {
      if (churchAdmin) {
        if (
          safe?.startsWith('/admin') ||
          safe?.startsWith('/preview/') ||
          safe?.startsWith('/p/')
        ) {
          return safe;
        }
        return '/admin/dashboard';
      }
      return '/access-denied';
    }

    if (plane === 'platform') {
      if (operator) {
        if (safe?.startsWith('/platform')) return safe;
        return '/platform';
      }
      return '/access-denied';
    }

    if (safe) {
      if (safe.startsWith('/admin') && !churchAdmin) {
        return membership ? memberFallbackPath(me) : '/access-denied';
      }
      if (safe.startsWith('/platform') && !operator) {
        return churchAdmin
          ? '/admin/dashboard'
          : membership
            ? memberFallbackPath(me)
            : '/access-denied';
      }
      if (safe.startsWith('/home') && membership) return safe;
      if (safe.startsWith('/platform') && operator) return safe;
      if (safe.startsWith('/admin') && churchAdmin) return safe;
      if (
        !safe.startsWith('/admin') &&
        !safe.startsWith('/platform') &&
        membership
      ) {
        return safe;
      }
    }

    if (operator && !membership && !churchAdmin) return '/platform';
    if (churchAdmin) return '/admin/dashboard';
    if (membership) return memberFallbackPath(me);
    if (operator) return '/access-denied?reason=no_membership';
    return '/home';
  } catch {
    if (plane === 'platform' || plane === 'church_admin' || plane === 'member') {
      return '/sign-in';
    }
    if (await signedInPlatformOperator()) {
      if (safe?.startsWith('/platform')) return safe;
      return '/platform';
    }
    if (safe && !safe.startsWith('/admin') && !safe.startsWith('/platform')) {
      return safe;
    }
    return '/home';
  }
}

/** Detect Better Auth / wrapped login payloads that require MFA. */
export function loginRequiresMfa(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const body = payload as Record<string, unknown>;
  if (body.twoFactorRedirect === true) return true;
  if (body.twoFactorRedirect === 'true') return true;
  const nested = body.data;
  if (nested && typeof nested === 'object') {
    return (nested as { twoFactorRedirect?: unknown }).twoFactorRedirect === true;
  }
  return false;
}
