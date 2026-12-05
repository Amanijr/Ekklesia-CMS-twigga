import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/app/_ekklesia/i18n/locale-switcher';
import { BrandMark, SkipLink } from '@/app/_ekklesia/ui';
import './auth-panel.css';

/**
 * Member-auth shell — mobile-first worship hero + form sheet.
 * Composition follows `docs/ekklesia/visual-reference-member-side.jpg`.
 * Real BrandMark only (not the mockup’s alternate ichthys).
 */
export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}): Promise<React.ReactElement> {
  const t = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');

  return (
    <div className="ek-auth-shell flex min-h-screen flex-col bg-background text-foreground">
      <SkipLink />

      <header className="ek-auth-hero relative isolate shrink-0 overflow-hidden text-[color:var(--sidebar-foreground)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/imagery/worship-cross.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-[color:var(--sidebar-background)]"
          aria-hidden
        />

        <div className="relative z-10 flex items-start justify-between gap-3 px-5 pb-10 pt-5 sm:px-8 sm:pb-12 sm:pt-6">
          <div className="min-w-0">
            <BrandMark
              href="/"
              size={40}
              variant="symbol"
              surface="dark"
              withWordmark
              subline={t('heroTagline')}
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LocaleSwitcher tone="dark" />
            <Link
              href="/sign-in?help=1"
              className="rounded-sm text-xs font-medium text-white/85 underline-offset-2 hover:text-white hover:underline focus-ring"
            >
              {t('needHelp')}
            </Link>
          </div>
        </div>
      </header>

      <div className="ek-auth-sheet relative z-20 -mt-6 flex min-w-0 flex-1 flex-col rounded-t-[1.75rem] bg-[color:var(--background)] shadow-[0_-8px_28px_rgb(23_23_23_/_0.12)] sm:-mt-8">
        <main
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col px-5 pb-8 pt-8 outline-none sm:px-8 sm:pt-10"
        >
          <div className="ek-auth-form-enter mx-auto w-full max-w-[24rem]">{children}</div>
        </main>

        <footer className="border-t border-border/70 px-5 py-4 text-center text-xs text-muted-foreground sm:px-8">
          <p>
            <span className="font-semibold text-foreground">{tCommon('appName')}</span>
            {' · '}
            {t('footerTagline')}
          </p>
          <p className="mt-1">
            {t('helpPrompt')}{' '}
            <Link
              href="/sign-in?help=1"
              className="link-ink font-medium underline-offset-2 hover:underline focus-ring rounded-sm"
            >
              {t('helpLink')}
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
