/**
 * Three application planes on one identity.
 *
 * Production hosts (when configured):
 *   ekklessia.app              → member
 *   admin.ekklessia.app        → church_admin
 *   platformadmin.ekklessia.app → platform
 *
 * Unconfigured / localhost stays `unrestricted` (path-based shells) so local
 * development is unchanged. Authorization is still enforced in handlers.
 */

export type AppPlane = 'member' | 'church_admin' | 'platform' | 'unrestricted';

export type DomainAccessDecision =
  | 'allow'
  | 'deny'
  | 'sign_in'
  | 'no_membership';

const AUTH_PATH_PREFIXES = [
  '/sign-in',
  '/verify',
  '/register',
  '/forgot',
  '/reset',
  '/access-denied',
  '/register-church',
  '/check-in',
] as const;

function normalizeHost(raw: string | null | undefined): string {
  return (raw ?? '').split(':')[0]?.toLowerCase().trim() ?? '';
}

function envHost(name: string): string {
  const raw =
    typeof process !== 'undefined' ? process.env[name]?.trim().toLowerCase() : '';
  return raw ? raw.split(':')[0]! : '';
}

export function memberHost(): string {
  return envHost('NEXT_PUBLIC_MEMBER_HOST') || envHost('AUTH_MEMBER_HOST');
}

export function churchAdminHost(): string {
  return envHost('NEXT_PUBLIC_ADMIN_HOST') || envHost('AUTH_ADMIN_HOST');
}

export function platformAdminHost(): string {
  return (
    envHost('NEXT_PUBLIC_PLATFORM_HOST') ||
    envHost('AUTH_PLATFORM_HOST') ||
    envHost('NEXT_PUBLIC_PLATFORMADMIN_HOST')
  );
}

export function classifyAppPlane(hostname: string | null | undefined): AppPlane {
  const host = normalizeHost(hostname);
  if (!host) return 'unrestricted';

  const member = memberHost();
  const admin = churchAdminHost();
  const platform = platformAdminHost();

  if (platform && host === platform) return 'platform';
  if (admin && host === admin) return 'church_admin';
  if (member && (host === member || host === `www.${member}`)) return 'member';

  if (host === 'platformadmin.localhost' || host === 'platformadmin.ekklessia.app') {
    return 'platform';
  }
  if (host === 'admin.localhost' || host === 'admin.ekklessia.app') {
    return 'church_admin';
  }
  if (host === 'ekklessia.app' || host === 'www.ekklessia.app') {
    return 'member';
  }

  return 'unrestricted';
}

export function classifyAppPlaneFromRequest(request: Request): AppPlane {
  const host = request.headers.get('host') ?? request.headers.get('x-forwarded-host');
  return classifyAppPlane(host);
}

export function isAuthOrPublicPath(pathname: string): boolean {
  return AUTH_PATH_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function isPlatformPath(pathname: string): boolean {
  return pathname === '/platform' || pathname.startsWith('/platform/');
}

export function isChurchAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

/** 24h staff phone preview (`/preview/{token}`). Copied from admin origin. */
export function isStaffPreviewPath(pathname: string): boolean {
  return pathname === '/preview' || pathname.startsWith('/preview/');
}

/** Audience-gated pastoral share permalink. */
export function isSharePermalinkPath(pathname: string): boolean {
  return pathname === '/p' || pathname.startsWith('/p/');
}

export function isPlatformApiPath(pathname: string): boolean {
  return pathname.startsWith('/api/v1/platform');
}

export function isAuthApiPath(pathname: string): boolean {
  return pathname.startsWith('/api/v1/auth');
}

/**
 * Whether a page path belongs on this plane. APIs are decided separately.
 * `unrestricted` allows every path (local single-host).
 */
export function planeAllowsPagePath(plane: AppPlane, pathname: string): boolean {
  if (plane === 'unrestricted') return true;
  if (isAuthOrPublicPath(pathname)) return true;
  if (pathname.startsWith('/_next') || pathname.startsWith('/api/')) return true;

  if (plane === 'platform') {
    return isPlatformPath(pathname) || pathname === '/';
  }
  if (plane === 'church_admin') {
    return (
      isChurchAdminPath(pathname) ||
      isStaffPreviewPath(pathname) ||
      isSharePermalinkPath(pathname) ||
      pathname === '/'
    );
  }
  return !isPlatformPath(pathname) && !isChurchAdminPath(pathname);
}

export function defaultPathForPlane(plane: AppPlane): string {
  if (plane === 'platform') return '/platform';
  if (plane === 'church_admin') return '/admin/dashboard';
  return '/home';
}

export type DomainAccessInput = {
  plane: AppPlane;
  authenticated: boolean;
  sessionValid: boolean;
  isPlatformOperator: boolean;
  hasChurchMembership: boolean;
  hasChurchAdminRole: boolean;
  /** Session church vs requested church for tenant isolation. */
  sessionChurchId?: string | null;
  requestedChurchId?: string | null;
};

/**
 * Server-side access table for the three production planes.
 * Does not grant church admin from platform operator, or platform from membership.
 */
export function decideDomainAccess(input: DomainAccessInput): DomainAccessDecision {
  if (!input.authenticated || !input.sessionValid) return 'sign_in';

  if (
    input.requestedChurchId &&
    input.sessionChurchId &&
    input.requestedChurchId !== input.sessionChurchId
  ) {
    return 'deny';
  }

  if (input.plane === 'unrestricted') return 'allow';

  if (input.plane === 'member') {
    if (input.hasChurchMembership) return 'allow';
    if (input.isPlatformOperator) return 'no_membership';
    return 'deny';
  }

  if (input.plane === 'church_admin') {
    if (input.hasChurchAdminRole) return 'allow';
    return 'deny';
  }

  if (input.plane === 'platform') {
    if (input.isPlatformOperator) return 'allow';
    return 'deny';
  }

  return 'deny';
}

/** Church-admin role codes are anything other than the member portal role. */
export function hasChurchAdminRoleFromCodes(
  roleCodes: ReadonlyArray<string | { code: string }>,
): boolean {
  return roleCodes.some((r) => {
    const code = typeof r === 'string' ? r : r.code;
    return Boolean(code) && code !== 'member';
  });
}

export function memberPermissionsOnly(
  permissions: ReadonlyArray<string>,
  memberCatalogue: ReadonlyArray<string>,
): string[] {
  const allowed = new Set(memberCatalogue);
  return permissions.filter((p) => allowed.has(p));
}
