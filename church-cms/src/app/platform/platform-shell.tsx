'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AdminShell, type NavGroup } from '@/app/_ekklesia/shell';
import { navGroupsFromConsole } from './platform-console';
import { platformApi } from './platform-api';
import { PlatformTopbarCenter, PlatformTopbarEnd } from './platform-topbar';

/**
 * Platform Admin shell — shared Ekklesia AdminShell chrome with permission-aware nav
 * driven by `PLATFORM_CONSOLE`.
 */
export function PlatformShell({ children }: { children: ReactNode }) {
  const [perms, setPerms] = useState<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    platformApi<{ permissions: string[]; isAdmin: boolean }>(
      '/api/v1/platform/me',
    )
      .then((res) => {
        if (cancelled) return;
        setPerms(new Set(res.permissions));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status =
          err && typeof err === 'object' && 'status' in err
            ? Number((err as { status?: number }).status)
            : 0;
        if (status === 401) {
          window.location.replace(
            `/sign-in?redirect=${encodeURIComponent('/platform')}`,
          );
          return;
        }
        window.location.replace('/access-denied');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const groups: NavGroup[] = useMemo(() => {
    if (!perms) return [];
    return navGroupsFromConsole(perms);
  }, [perms]);

  return (
    <AdminShell
      groups={groups}
      churchName="Platform Admin"
      brandHref="/platform"
      topbarCenter={<PlatformTopbarCenter />}
      topbarEnd={<PlatformTopbarEnd />}
      footerProps={{
        tagline: (
          <>
            <span className="font-semibold text-foreground">Ekklesia</span> ·
            platform control plane
          </>
        ),
      }}
    >
      {children}
    </AdminShell>
  );
}
