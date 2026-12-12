'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { cn } from '../ui/utils';
import {
  deriveChurchThemeVars,
  type ChurchBrandingColours,
} from './church-theme-vars';

export interface ChurchThemeScopeProps {
  branding?: ChurchBrandingColours | null;
  className?: string;
  children: ReactNode;
}

/**
 * Applies church branding colours as scoped CSS variables on admin + member shells.
 * Ivory/white canvas and typography stay on the global design system.
 */
export function ChurchThemeScope({
  branding,
  className,
  children,
}: ChurchThemeScopeProps): React.ReactElement {
  const style = useMemo((): CSSProperties | undefined => {
    const vars = deriveChurchThemeVars(branding ?? {});
    return Object.keys(vars).length > 0 ? (vars as CSSProperties) : undefined;
  }, [branding?.primaryColor, branding?.secondaryColor, branding?.accentColor]);

  return (
    <div
      data-church-theme={style ? 'custom' : 'default'}
      className={cn('church-theme-scope flex min-h-dvh flex-1 flex-col', className)}
      style={style}
    >
      {children}
    </div>
  );
}