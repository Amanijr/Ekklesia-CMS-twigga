'use client';

import { useState, type ReactNode } from 'react';
import { SkipLink } from '../ui/skip-link';
import { cn } from '../ui/utils';
import { AppFooter, type AppFooterProps } from './app-footer';
import { BottomNav, type BottomNavItem } from './bottom-nav';
import { MemberSideRail } from './member-side-rail';
import { MobileDrawer } from './mobile-drawer';
import type { NavGroup } from './role-nav';
import { Topbar } from './topbar';

/** Props for `<MemberShell>`. */
export interface MemberShellProps {
  /**
   * Nav groups shown in the overflow drawer on mobile.
   * Keep groups shallow (1–2 items).
   */
  drawerGroups: readonly NavGroup[];
  /** Phone-first bottom tabs (4 items recommended, max 5). */
  bottomItems: readonly BottomNavItem[];
  /**
   * Links in the desktop (lg+) side rail. Defaults to the bottom nav items.
   */
  desktopItems?: readonly BottomNavItem[];
  /** Right cluster on the phone topbar (notifications, language, account). */
  topbarEnd?: ReactNode;
  /**
   * Desktop rail footer. Stacked account/language chrome — not the phone
   * topbar cluster (that wrapping row is what made the rail look broken).
   */
  railFooter?: ReactNode;
  /** Sticky banner above content (e.g. "Giving pledge due"). */
  banner?: ReactNode;
  /** Church name for the drawer / rail brand subline. */
  churchName?: string;
  /** Tenant logo for the mobile topbar and desktop rail. */
  churchLogoUrl?: string | null;
  /** Optional drawer footer (e.g. language switcher). */
  drawerFooter?: ReactNode;
  /** Footer customisation. */
  footerProps?: AppFooterProps;
  children: ReactNode;
}

/**
 * Member-facing shell.
 *
 * - Phones: compact topbar + content + sticky bottom nav + off-canvas drawer.
 * - Desktop (lg+): Instagram-style left rail (no top bar); feed column + footer.
 */
export function MemberShell({
  drawerGroups,
  bottomItems,
  desktopItems,
  topbarEnd,
  railFooter,
  banner,
  churchName,
  churchLogoUrl,
  drawerFooter,
  footerProps,
  children,
}: MemberShellProps): React.ReactElement {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const railItems = desktopItems ?? bottomItems;

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <SkipLink />
      <MemberSideRail
        items={railItems}
        churchName={churchName}
        churchLogoUrl={churchLogoUrl}
        footer={railFooter}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {banner ? (
          <div className="border-b border-border bg-surface">{banner}</div>
        ) : null}
        {/* Phone / tablet compact chrome — hidden when the side rail takes over. */}
        <div className="lg:hidden">
          <Topbar
            endSlot={topbarEnd}
            variant="member"
            brandSubline={churchName}
            churchLogoUrl={churchLogoUrl}
          />
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'flex-1 outline-none',
            'px-3 py-4 min-[360px]:px-4 min-[360px]:py-5 sm:px-6 sm:py-6',
            'pb-24 lg:pb-6',
          )}
        >
          <div className="mx-auto w-full max-w-lg md:max-w-2xl">{children}</div>
        </main>
        <AppFooter className="hidden lg:block" {...footerProps} />
        <BottomNav items={bottomItems} />
        <MobileDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          groups={drawerGroups}
          churchName={churchName}
          footer={drawerFooter}
        />
      </div>
    </div>
  );
}
