'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  apiFetch,
  ApiError,
  hasAdminShellAccess,
  SessionProvider,
  type Session,
} from '@/app/_ekklesia/session';
import { AdminShell } from '@/app/_ekklesia/shell';
import { ToastProvider } from '@/app/_ekklesia/ui';
import { syncLocaleCookie } from '@/i18n/sync-locale-cookie';
import {
  FINANCE_WORKSPACE_HOME,
  isFinanceWorkspace,
  isFinanceWorkspaceRoute,
} from '../_lib/finance-workspace';
import { buildAdminGroups } from '../_lib/nav-groups';
import { useAdminNavLabels } from '../_lib/use-admin-nav-labels';
import type { AuthMeResponse } from '../_lib/api-types';
import { toUiSession } from '../_lib/session-mapper';
import { TopbarEnd } from './topbar-end';
import { SidebarFooter } from './sidebar-footer';
import { SessionBanner } from './session-banner';

interface AdminProvidersProps {
  children: ReactNode;
}

/** Admin shell access from the UI session (roles / permissions / platform). */
function sessionHasAdminShellAccess(session: Session | null): boolean {
  if (!session) return false;
  return hasAdminShellAccess({
    roles: session.roles,
    permissions: session.permissions,
    user: { isPlatformOperator: session.user.isPlatformOperator },
  });
}

/**
 * Client-side root for the `(admin)` route group.
 *
 * Mounts a single `<ToastProvider>` + `<SessionProvider>` + `<AdminShell>`
 * for every admin page. The session is fetched client-side via `apiFetch`
 * (which attaches dev-auth headers when enabled) so the shell survives
 * browser-only identity in pilot and real session cookies in production.
 *
 * While loading, the shell renders with an empty nav + a soft banner. On
 * fetch failure, the banner surfaces the error without blocking the page —
 * child routes can still mount and render their own empty states.
 */
export function AdminProviders({ children }: AdminProvidersProps): React.ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const me = await apiFetch<AuthMeResponse>('/api/v1/auth/me');
        if (cancelled) return;
        setSession(toUiSession(me));
        setError(null);
        // Align cookie with profile locale after paint — hard reload if it
        // changed so SSR and client catalogs never diverge mid-hydrate.
        const localeChanged = await syncLocaleCookie(me.locale);
        if (!cancelled && localeChanged) {
          window.location.reload();
          return;
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err : new Error('Failed to load session'),
          );
          setSession(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();

    const onRefresh = (): void => {
      void load();
    };
    window.addEventListener('ek-session-refresh', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('ek-session-refresh', onRefresh);
    };
  }, []);

  const navLabels = useAdminNavLabels();
  const groups = useMemo(
    () => buildAdminGroups(session, navLabels),
    [session, navLabels],
  );
  const churchName = session?.church?.name;

  useEffect(() => {
    if (loading) return;
    if (typeof window === 'undefined') return;
    if (!session) {
      const next = encodeURIComponent(
        `${window.location.pathname}${window.location.search}`,
      );
      window.location.replace(`/sign-in?redirect=${next}`);
      return;
    }
    // Pure member-portal accounts belong on /home, not the admin shell.
    // Member role still carries some *:read perms that used to light up admin nav.
    if (!sessionHasAdminShellAccess(session)) {
      window.location.replace('/home');
      return;
    }
    // Platform operators without an entered church have no tenant dashboard.
    // Church APIs return 401, so the admin dashboard stays empty.
    if (session.user.isPlatformOperator && !session.church) {
      window.location.replace('/platform');
    }
  }, [loading, session]);

  const adminAllowed = sessionHasAdminShellAccess(session);
  const churchlessPlatformOperator = Boolean(
    session?.user.isPlatformOperator && !session.church,
  );

  // Finance-only users stay inside the finance workspace (UI scoping; the API
  // still enforces permissions). Hold rendering while redirecting so no
  // non-finance page mounts and fires its data calls.
  const financeOnly = Boolean(
    session && adminAllowed && isFinanceWorkspace(session.permissions),
  );
  const outsideFinanceWorkspace =
    financeOnly && !isFinanceWorkspaceRoute(pathname ?? '');

  useEffect(() => {
    if (outsideFinanceWorkspace) router.replace(FINANCE_WORKSPACE_HOME);
  }, [outsideFinanceWorkspace, router]);

  return (
    <SessionProvider session={session} loading={loading}>
      <ToastProvider>
        {loading ||
        !session ||
        !adminAllowed ||
        churchlessPlatformOperator ||
        outsideFinanceWorkspace ? (
          <div className="flex min-h-dvh items-center justify-center bg-[color:var(--ek-ivory)] text-sm text-[color:var(--ek-charcoal-muted)]">
            {loading ? 'Loading…' : null}
          </div>
        ) : (
          <AdminShell
            groups={groups}
            churchName={churchName ?? undefined}
            topbarEnd={<TopbarEnd />}
            sidebarFooter={<SidebarFooter />}
            banner={error ? <SessionBanner error={error} /> : undefined}
          >
            {children}
          </AdminShell>
        )}
      </ToastProvider>
    </SessionProvider>
  );
}
