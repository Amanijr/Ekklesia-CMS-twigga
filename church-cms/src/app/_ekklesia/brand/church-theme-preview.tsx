'use client';

import { useMemo, type CSSProperties } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '../ui';
import { deriveChurchThemeVars, type ChurchBrandingColours } from './church-theme-vars';

export interface ChurchThemePreviewProps {
  branding: ChurchBrandingColours;
}

/** Live miniature of how church colours map onto semantic tokens. */
export function ChurchThemePreview({
  branding,
}: ChurchThemePreviewProps): React.ReactElement {
  const t = useTranslations('AdminSettings');
  const style = useMemo((): CSSProperties => {
    return deriveChurchThemeVars(branding) as CSSProperties;
  }, [branding.primaryColor, branding.secondaryColor, branding.accentColor]);

  return (
    <div className="rounded-md border border-border bg-surface-muted/50 p-4">
      <p className="text-sm font-medium text-foreground">{t('themePreviewTitle')}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{t('themePreviewHint')}</p>
      <div
        className="mt-3 rounded-md border border-border bg-background p-4"
        style={Object.keys(style).length > 0 ? style : undefined}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground">
            {t('themePreviewPrimary')}
          </span>
          <span className="rounded-md bg-brand-gold px-3 py-1.5 text-sm font-medium text-foreground">
            {t('themePreviewAccent')}
          </span>
          <span className="rounded-md bg-sky-soft px-3 py-1.5 text-sm font-medium text-sky">
            {t('themePreviewSupporting')}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="primary">
            {t('themePreviewCta')}
          </Button>
          <Button type="button" size="sm" variant="secondary">
            {t('themePreviewSecondary')}
          </Button>
        </div>
        <p className="mt-3 text-sm text-[color:var(--brand-gold-ink)]">
          {t('themePreviewGoldInk')}
        </p>
      </div>
    </div>
  );
}