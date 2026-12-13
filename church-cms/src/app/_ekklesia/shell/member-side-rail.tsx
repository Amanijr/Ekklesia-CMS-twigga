'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore, type ReactNode } from 'react';
import { Icon } from '../icons';
import { BrandMark } from '../ui/brand-mark';
import { cn } from '../ui/utils';
import type { BottomNavItem } from './bottom-nav';

const STORAGE_KEY = 'ek-member-rail-collapsed';
const NARROW_MQ = '(max-width: 1279px)';

const collapsedListeners = new Set<() => void>();

function readCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    /* ignore quota / private mode */
  }
  return window.matchMedia(NARROW_MQ).matches;
}

function subscribeCollapsed(onStoreChange: () => void): () => void {
  collapsedListeners.add(onStoreChange);
  const mq = window.matchMedia(NARROW_MQ);
  const onStorage = (event: StorageEvent): void => {
    if (event.key === STORAGE_KEY || event.key === null) onStoreChange();
  };
  mq.addEventListener('change', onStoreChange);
  window.addEventListener('storage', onStorage);
  return () => {
    collapsedListeners.delete(onStoreChange);
    mq.removeEventListener('change', onStoreChange);
    window.removeEventListener('storage', onStorage);
  };
}

function writeCollapsed(next: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
  } catch {
    /* ignore quota / private mode */
  }
  for (const listener of collapsedListeners) listener();
}

/** Shared by rail links and the More / profile controls in the footer. */
export const MEMBER_RAIL_ITEM_CLASS = cn(
  'relative inline-flex w-full items-center rounded-xl text-[15px] font-normal leading-none',
  'min-h-12 gap-4 px-3 text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring',
  'group-data-[collapsed=true]/rail:size-12 group-data-[collapsed=true]/rail:min-h-0',
  'group-data-[collapsed=true]/rail:w-12 group-data-[collapsed=true]/rail:justify-center',
  'group-data-[collapsed=true]/rail:gap-0 group-data-[collapsed=true]/rail:px-0',
);

export function useMemberRailCollapsed(): {
  collapsed: boolean;
  toggle: () => void;
} {
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    () => false,
  );
  return {
    collapsed,
    toggle: () => writeCollapsed(!collapsed),
  };
}

export interface MemberSideRailProps {
  items: readonly BottomNavItem[];
  churchName?: string;
  churchLogoUrl?: string | null;
  /** Profile + More — sits at the bottom of the rail, Instagram-style. */
  footer?: ReactNode;
  className?: string;
}

/**
 * Instagram-style left rail for member desktop (lg+).
 * Quiet chrome, airy rows, retracts to icons below xl (and on demand).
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
  const { collapsed } = useMemberRailCollapsed();

  return (
    <aside
      data-collapsed={collapsed ? 'true' : undefined}
      className={cn(
        'group/rail sticky top-0 z-30 hidden h-dvh shrink-0 flex-col bg-background text-foreground lg:flex',
        'border-r border-border/80 transition-[width] duration-200 ease-out',
        collapsed
          ? 'w-[var(--layout-sidebar-collapsed,4.5rem)]'
          : 'w-[15.5rem]',
        className,
      )}
      aria-label={collapsed ? t('primaryNavCollapsed') : t('primaryNav')}
    >
      <div
        className={cn(
          'flex items-center',
          collapsed ? 'justify-center px-2 pb-4 pt-7' : 'px-3 pb-5 pt-8',
        )}
      >
        {churchLogoUrl ? (
          <Link
            href="/church"
            className="inline-flex min-w-0 items-center gap-3 rounded-full focus-ring"
            aria-label={churchName ?? t('appName')}
            title={collapsed ? churchName : undefined}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={churchLogoUrl}
              alt=""
              className="size-8 shrink-0 rounded-full object-cover"
            />
            {churchName ? (
              <span
                className={cn(
                  'truncate text-[22px] font-semibold tracking-tight text-foreground',
                  collapsed && 'sr-only',
                )}
              >
                {churchName}
              </span>
            ) : null}
          </Link>
        ) : (
          <BrandMark
            href="/home"
            size={collapsed ? 28 : 32}
            variant="logo"
            surface="light"
            withWordmark={!collapsed}
            subline={undefined}
          />
        )}
      </div>

      <nav
        className={cn(
          'flex flex-1 flex-col overflow-y-auto',
          collapsed ? 'items-center gap-1 px-2' : 'gap-0.5 px-3',
        )}
        aria-label={t('primary')}
      >
        {items.map((item) => {
          const active =
            item.href === '/home'
              ? pathname === '/home'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                MEMBER_RAIL_ITEM_CLASS,
                active && 'font-semibold text-foreground',
              )}
            >
              <Icon
                name={item.icon}
                size={24}
                className={active ? 'text-[color:var(--brand-gold-ink)]' : undefined}
              />
              <span className={cn('truncate', collapsed && 'sr-only')}>{item.label}</span>
              {item.endSlot ? (
                <span
                  className={cn(
                    'shrink-0',
                    collapsed
                      ? 'absolute right-2.5 top-2.5'
                      : 'ml-auto',
                  )}
                >
                  {item.endSlot}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {footer ? (
        <div
          className={cn(
            'mt-auto flex flex-col pb-3',
            collapsed ? 'items-center gap-1 px-2' : 'gap-0.5 px-3',
          )}
        >
          {footer}
        </div>
      ) : null}
    </aside>
  );
}
