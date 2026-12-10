import { churchLogoContentUrl } from './constants';
import type { ResolvedChurchSettings } from './settings-schema';

type ChurchRow = {
  id: string;
  name: string;
  shortName: string | null;
  displayName: string | null;
  slug: string;
  timezone: string;
  defaultLocale: string;
};

type SettingsRow = {
  churchId: string;
  settings: unknown;
  updatedAt: Date;
};

export function toChurchResponse(
  row: ChurchRow,
  opts?: {
    logoMediaId?: string | null;
    coverMediaId?: string | null;
    config?: ResolvedChurchSettings;
  },
) {
  const logoMediaId = opts?.logoMediaId ?? null;
  const coverMediaId =
    opts?.coverMediaId ?? opts?.config?.branding.coverMediaId ?? null;
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName ?? null,
    displayName: row.displayName ?? null,
    slug: row.slug,
    timezone: row.timezone,
    defaultLocale: row.defaultLocale,
    logoMediaId,
    logoUrl: churchLogoContentUrl(logoMediaId),
    coverMediaId,
    coverUrl: churchLogoContentUrl(coverMediaId),
    config: opts?.config,
  };
}

export function toChurchSettingsResponse(row: SettingsRow) {
  return {
    churchId: row.churchId,
    settings: (row.settings ?? {}) as Record<string, unknown>,
    updatedAt: row.updatedAt.toISOString(),
  };
}
