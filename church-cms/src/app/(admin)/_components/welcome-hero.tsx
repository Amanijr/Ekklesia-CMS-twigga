'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useSession } from '@/app/_ekklesia/session';
import { useIsClient } from '@/app/_ekklesia/ui';

interface WelcomeHeroProps {
  /** Overrides the default "what's happening at {church}" subtitle. */
  subtitle?: string;
  /** Call-to-action buttons rendered under the subtitle. */
  actions?: ReactNode;
}

/**
 * Welcome hero shared by the admin dashboard and the finance workspace
 * landing — church cover (Branding) behind a time-of-day greeting.
 */
export function WelcomeHero({ subtitle, actions }: WelcomeHeroProps): React.ReactElement {
  const t = useTranslations('AdminPages');
  const { user, church, loading: sessionLoading } = useSession();

  // Time-of-day greeting is client-only (server clock/timezone differ), so
  // render the neutral fallback until hydrated.
  const isClient = useIsClient();
  const greeting = isClient
    ? buildGreeting((key) => t(key))
    : t('dashboardWelcome');

  const churchLabel = church?.name ?? t('yourChurch');
  // displayName can fall back to the email address; show a tidy first name.
  const rawFirst = user?.displayName?.split(/[\s@._]/)[0] ?? '';
  const firstName = rawFirst ? rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1) : '';
  const heroSrc =
    church?.coverUrl ||
    (church?.coverMediaId
      ? `/api/v1/media/${church.coverMediaId}/content`
      : null) ||
    (church?.config?.branding.coverMediaId
      ? `/api/v1/media/${church.config.branding.coverMediaId}/content`
      : null) ||
    '/brand/imagery/hero-church.jpg';

  return (
    <section
      aria-labelledby="dashboard-welcome"
      className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-card"
    >
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={heroSrc}
          src={heroSrc}
          alt=""
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/92 to-surface/35" />
      </div>
      <div className="relative flex min-h-[11rem] flex-col justify-center gap-2 px-5 py-7 sm:px-8 sm:py-9 lg:max-w-[58%]">
        <p className="text-xs font-medium tracking-normal text-muted-foreground">
          {sessionLoading ? '…' : churchLabel}
        </p>
        <h1
          id="dashboard-welcome"
          className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
        >
          {greeting}
          {firstName ? (
            <>
              {greeting.includes(',') ? '' : ','}{' '}
              <span className="text-[color:var(--brand-gold-ink)]">{firstName}</span>
            </>
          ) : null}
        </h1>
        <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
          {subtitle ?? t('dashboardWhatsHappening', { church: churchLabel })}
        </p>
        {actions ? <div className="mt-2 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </section>
  );
}

function buildGreeting(
  translate: (key: 'goodMorning' | 'goodAfternoon' | 'goodEvening') => string,
): string {
  const hour = new Date().getHours();
  if (hour < 5) return translate('goodEvening');
  if (hour < 12) return translate('goodMorning');
  if (hour < 17) return translate('goodAfternoon');
  return translate('goodEvening');
}
