'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '../icons';
import { BrandMark } from '../ui/brand-mark';
import { cn } from '../ui/utils';

/** Props for `<Topbar>`. */
export interface TopbarProps {
  /**
   * Fires when the mobile menu button is pressed.
   * The host screen wires this to a `<MobileDrawer>`.
   */
  onOpenDrawer?: () => void;
  /** Context displayed between the brand and the right cluster. */
  centerSlot?: ReactNode;
  /** Right cluster (notifications, language switcher, account menu). */
  endSlot?: ReactNode;
  /** Hide the mobile brand mark (useful when it duplicates a page header). */
  hideMobileBrand?: boolean;
  /** Optional church/context name shown beside the mobile brand mark. */
  brandSubline?: string;
  /** Tenant church logo URL — shown as a round mark next to the product brand. */
  churchLogoUrl?: string | null;
  /** Brand link target for the mobile admin mark. */
  brandHref?: string;
  /** Variant swaps the padding + border treatment. */
  variant?: 'admin' | 'member';
  className?: string;
}

/**
 * Sticky top header shared by admin + member shells.
 *
 * - Shows a hamburger on `< lg` for the sidebar/drawer pattern.
 * - Carries the brand mark on `< lg` so mobile users always see identity.
 * - Hosts a flexible right-side cluster (notifications, user, language).
 */
export function Topbar({
  onOpenDrawer,
  centerSlot,
  endSlot,
  hideMobileBrand = false,
  brandSubline,
  churchLogoUrl,
  brandHref,
  variant = 'admin',
  className,
}: TopbarProps): React.ReactElement {
  const t = useTranslations('Common');
  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-[var(--layout-topbar-height,3.5rem)] items-center gap-2 border-b border-border bg-surface px-4',
        variant === 'member' && 'border-border/70',
        className,
      )}
    >
      {onOpenDrawer && variant !== 'member' ? (
        <button
          type="button"
          onClick={onOpenDrawer}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring lg:hidden"
          aria-label={t('openNav')}
        >
          <Icon name="menu" size={20} />
        </button>
      ) : null}
      {hideMobileBrand ? null : (
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden lg:hidden [&>a]:shrink-0">
          {variant === 'member' && churchLogoUrl ? (
            <Link
              href="/church"
              className="inline-flex shrink-0 focus-ring rounded-full"
              aria-label={brandSubline ?? t('appName')}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={churchLogoUrl}
                alt=""
                className="size-9 rounded-full object-cover ring-1 ring-border"
              />
            </Link>
          ) : (
            <BrandMark
              href={
                variant === 'admin'
                  ? (brandHref ?? '/admin/dashboard')
                  : '/home'
              }
              size={variant === 'member' ? 34 : 28}
              variant={variant === 'member' ? 'logo' : 'symbol'}
              surface="light"
              withWordmark={variant !== 'member'}
              className={
                variant === 'admin'
                  ? 'max-[30rem]:[&>span:last-child]:hidden'
                  : undefined
              }
            />
          )}
          {brandSubline ? (
            <span
              className={cn(
                // Drop the name under ~340px so logo + actions still fit.
                'hidden min-[340px]:inline max-w-[7.5rem] truncate min-[400px]:max-w-[10rem] sm:max-w-[14rem]',
                variant === 'member'
                  ? 'text-sm font-medium text-foreground'
                  : 'text-xs text-muted-foreground',
              )}
            >
              {brandSubline}
            </span>
          ) : null}
        </div>
      )}
      {centerSlot ? (
        <div className="hidden min-w-0 flex-1 items-center lg:flex">{centerSlot}</div>
      ) : (
        <div className="hidden flex-1 lg:block" />
      )}
      {endSlot ? (
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">{endSlot}</div>
      ) : null}
    </header>
  );
}
