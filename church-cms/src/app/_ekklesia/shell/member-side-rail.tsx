'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { BrandMark } from '../ui/brand-mark';
import { cn } from '../ui/utils';
import type { BottomNavItem } from './bottom-nav';

export interface MemberSideRailProps {
  items: readonly BottomNavItem[];
  churchName?: string;
  churchLogoUrl?: string | null;
  /** Notifications, locale, account — sits at the bottom of the rail. */
  footer?: ReactNode;
  className?: string;
}

/**
 * Instagram-style left rail for member desktop (lg+).
 * Light Ekklesia surface; gold soft-pill for the active route.
 */
export function MemberSideRail({
  items,
  churchName,
  churchLogoUrl,
  footer,
  className,
}: MemberSideRailProps): React.ReactElement {
  const t = useTranslations('Common');
  const pathname = usePathname() ?? '';

  return (
    <aside
      className={cn(
        'sticky top-0 z-30 hidden h-dvh w-[var(--layout-sidebar-width,16rem)] shrink-0 flex-col',
        'border-r border-border bg-surface text-foreground lg:flex',
        className,
      )}
      aria-label={t('primary')}
    >
      <div className="flex h-[var(--layout-topbar-height,3.5rem)] items-center gap-2 border-b border-border/70 px-4">
        {churchLogoUrl ? (
          <Link
            href="/church"
            className="inline-flex min-w-0 items-center gap-2.5 rounded-full focus-ring"
            aria-label={churchName ?? t('appName')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={churchLogoUrl}
              alt=""
              className="size-9 shrink-0 rounded-full object-cover ring-1 ring-border"
            />
            {churchName ? (
              <span className="truncate text-sm font-semibold text-foreground">
                {churchName}
              </span>
            ) : null}
          </Link>
        ) : (
          <BrandMark
            href="/home"
            size={32}
            variant="logo"
            surface="light"
            withWordmark
            subline={churchName}
          />
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3" aria-label={t('primary')}>
        {items.map((item) => {
          const active =
            item.href === '/home'
              ? pathname === '/home'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-[var(--touch-target,2.75rem)] items-center gap-3 rounded-lg px-3 text-sm font-medium focus-ring',
                active
                  ? 'bg-[color:var(--brand-gold-tint)] text-[color:var(--brand-gold-ink)]'
                  : 'text-muted-foreground hover:bg-surface-muted hover:text-foreground',
              )}
            >
              <Icon name={item.icon} size={22} />
              <span className="truncate">{item.label}</span>
              {item.endSlot ? (
                <span className="ml-auto shrink-0">{item.endSlot}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {footer ? (
        <div className="mt-auto flex flex-col gap-2 border-t border-border/70 p-3">
          {footer}
        </div>
      ) : null}
    </aside>
  );
}
