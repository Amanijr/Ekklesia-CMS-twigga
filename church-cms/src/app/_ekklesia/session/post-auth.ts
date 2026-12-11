import { normalizeTanzaniaPhoneE164 } from '@/platform/phone';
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
  if (isPlatformOperatorSession(me)) return true;
  const roles = me.roles ?? [];
  if (roles.length > 0) {
    // Explicit member-only assignment must never enter the admin shell,
    // even if some *:read permissions overlap with admin nav gates.
    return roles.some((r) => r.code && r.code !== 'member');
  }
  if (me.mfaRequired) return true;
  const perms = new Set(me.permissions ?? []);
  return ADMIN_HINT_PERMISSIONS.some((code) => perms.has(code));
}

function memberFallbackPath(me: AuthMeForRedirect): string {
  if (me.organisationUser && me.organisationUser.onboardingCompleted !== true) {
    return '/onboarding';
  }
  return '/home';
}

/**
 * After PIN (or MFA) succeeds, pick where to send the user.
 *
 * - Explicit safe `redirect` wins only when the user is allowed there
 *   (members are not sent into `/admin/*` via stale redirect query params).
 * - Platform operators land on `/platform`.
 * - Otherwise church admins land on `/admin/dashboard`, members on `/home`.
 */
export async function resolvePostAuthPath(
  requestedRedirect?: string | null,
): Promise<string> {
  const safe = sanitizeAppRedirect(requestedRedirect);

  try {
    const me = await apiFetch<AuthMeForRedirect>('/api/v1/auth/me', {
      skipDevAuth: true,
    });
    const operator =
      isPlatformOperatorSession(me) || (await signedInPlatformOperator());
    const admin = hasAdminShellAccess(me) || operator;

    if (operator) {
      if (safe?.startsWith('/platform')) return safe;
      return '/platform';
    }

    if (safe) {
      if (safe.startsWith('/admin') && !admin) return memberFallbackPath(me);
      if (safe.startsWith('/platform')) {
        return admin ? '/admin/dashboard' : memberFallbackPath(me);
      }
      return safe;
    }

    if (admin) return '/admin/dashboard';
    return memberFallbackPath(me);
  } catch {
    if (await signedInPlatformOperator()) {
      if (safe?.startsWith('/platform')) return safe;
      return '/platform';
    }
    // Without /me we cannot trust an /admin redirect for a member session.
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
