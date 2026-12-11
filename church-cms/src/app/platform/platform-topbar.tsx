'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { FormEvent, useEffect, useState } from 'react';
import { LocaleSwitcher } from '@/app/_ekklesia/i18n/locale-switcher';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Avatar,
  Menu,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  SearchField,
} from '@/app/_ekklesia/ui';
import { PlatformNotificationBell } from './platform-notification-bell';

function appEnvironment(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_ENV?.trim();
  if (explicit) return explicit;
  if (process.env.NODE_ENV === 'production') return 'production';
  if (process.env.NODE_ENV === 'test') return 'test';
  return 'development';
}

function displayNameFrom(
  email: string | null | undefined,
  phone: string | null | undefined,
  fallback: string,
): string {
  if (email) {
    const parts = email
      .split('@')[0]!
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
    if (parts.length > 0) return parts.join(' ');
  }
  return phone?.trim() || fallback;
}

export function PlatformTopbarCenter() {
  const t = useTranslations('PlatformChrome');
  const router = useRouter();
  const [query, setQuery] = useState('');
  const env = appEnvironment();
  const envKey =
    env === 'production' || env === 'development' || env === 'test' || env === 'staging'
      ? env
      : null;

  function onSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const next = query.trim();
    if (next.length < 2) {
      router.push('/platform/search');
      return;
    }
    router.push(`/platform/search?q=${encodeURIComponent(next)}`);
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div className="hidden min-w-0 xl:block">
        <p className="truncate text-sm font-medium text-foreground">
          {t('controlPlane')}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {t('separateFromChurch')}
        </p>
      </div>
      <form className="min-w-0 max-w-md flex-1" onSubmit={onSearch} role="search">
        <SearchField
          dense
          label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery('')}
        />
      </form>
      <span
        className="shrink-0 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-muted-foreground"
        title={t('environment')}
      >
        {envKey ? t(envKey) : env}
      </span>
    </div>
  );
}

export function PlatformTopbarEnd() {
  const t = useTranslations('PlatformChrome');
  const router = useRouter();
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/v1/auth/me', { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          data?: {
            actor?: { email?: string | null; phoneE164?: string | null };
          };
          actor?: { email?: string | null; phoneE164?: string | null };
        };
      })
      .then((body) => {
        if (cancelled || !body) return;
        const actor = body.data?.actor ?? body.actor;
        setEmail(actor?.email ?? null);
        setDisplayName(
          displayNameFrom(actor?.email, actor?.phoneE164, t('signedIn')),
        );
      })
      .catch(() => {
        if (!cancelled) setDisplayName(t('signedIn'));
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function handleSignOut(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setSignOutError(null);
    try {
      const res = await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('logout failed');
      window.location.assign(new URL('/sign-in', window.location.origin));
    } catch {
      setSignOutError(t('signOutFail'));
      setBusy(false);
    }
  }

  const name = displayName ?? t('signedIn');

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <Link
        href="/platform/search"
        aria-label={t('openSearch')}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted focus-ring lg:hidden"
      >
        <Icon name="search" size={18} />
      </Link>
      <PlatformNotificationBell />
      <LocaleSwitcher tone="light" />
      <Menu
        align="end"
        label={t('operatorMenu')}
        trigger={
          <button
            type="button"
            className="inline-flex max-w-[14rem] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-foreground hover:bg-surface-muted focus-ring"
          >
            <Avatar name={name} size="sm" tone="charcoal" ring className="ring-border" />
            <span className="hidden min-w-0 md:block">
              <span className="block truncate font-semibold leading-tight">{name}</span>
              <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                {t('platformOperator')}
              </span>
            </span>
            <Icon
              name="chevron-down"
              size={14}
              className="shrink-0 text-muted-foreground"
            />
          </button>
        }
      >
        <MenuLabel>{t('platformOperator')}</MenuLabel>
        <div className="px-3 pb-2">
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
          {email ? (
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          ) : null}
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {t('signedInAs', { name })}
          </p>
        </div>
        <MenuSeparator />
        <MenuItem icon="search" onClick={() => router.push('/platform/search')}>
          {t('searchLabel')}
        </MenuItem>
        <MenuItem
          icon="settings"
          onClick={() => router.push('/platform/settings')}
        >
          {t('platformSettings')}
        </MenuItem>
        <MenuSeparator />
        {signOutError ? (
          <p className="px-3 py-1 text-xs text-[color:var(--danger-ink)]" role="alert">
            {signOutError}
          </p>
        ) : null}
        <MenuItem
          icon="logout"
          disabled={busy}
          onClick={() => {
            void handleSignOut();
          }}
        >
          {busy ? t('signingOut') : t('signOut')}
        </MenuItem>
      </Menu>
    </div>
  );
}
