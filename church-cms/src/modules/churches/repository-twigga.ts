import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { createTtlCache } from '@/platform/cache/ttl-cache';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type { UpdateChurchBody } from './schemas';

const PROFILE = 'church_profile';
const SETTINGS = 'church_settings';
const SLUG_INDEX = 'church_slug_index';
const CHURCH_INDEX = 'church_index';
const PROFILE_ID = 'self';
const SETTINGS_ID = 'self';

const CHURCH_TTL_MS = 60_000;
const churchProfileCache = createTtlCache<ReturnType<
  typeof churchRowFromDoc
> | null>(CHURCH_TTL_MS);
const churchSettingsCache = createTtlCache<ReturnType<
  typeof settingsRowFromDoc
> | null>(CHURCH_TTL_MS);

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function profilePath(churchId: string): string {
  return churchCollection(churchId, PROFILE);
}

function settingsPath(churchId: string): string {
  return churchCollection(churchId, SETTINGS);
}

function churchRowFromDoc(fields: Record<string, unknown>) {
  return {
    id: String(fields.id ?? fields.churchId),
    name: String(fields.name ?? ''),
    shortName: asString(fields.shortName),
    displayName: asString(fields.displayName),
    slug: String(fields.slug ?? ''),
    timezone: String(fields.timezone ?? 'Africa/Dar_es_Salaam'),
    defaultLocale: String(fields.defaultLocale ?? 'sw'),
    lifecycleStatus: String(fields.lifecycleStatus ?? 'active'),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

function settingsRowFromDoc(fields: Record<string, unknown>) {
  const settings =
    fields.settings &&
    typeof fields.settings === 'object' &&
    !Array.isArray(fields.settings)
      ? (fields.settings as Record<string, unknown>)
      : {};
  return {
    id: String(fields.id ?? fields.churchId),
    churchId: String(fields.churchId),
    settings,
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

export async function getChurchByIdTwigga(churchId: string) {
  const cached = churchProfileCache.get(churchId);
  if (cached !== undefined) return cached;
  const fields = await twiggaGetDocument(profilePath(churchId), PROFILE_ID);
  if (!fields || fields.deletedAt) {
    churchProfileCache.set(churchId, null);
    return null;
  }
  if (String(fields.id) !== churchId && String(fields.churchId) !== churchId) {
    churchProfileCache.set(churchId, null);
    return null;
  }
  const row = churchRowFromDoc({ ...fields, id: churchId });
  churchProfileCache.set(churchId, row);
  return row;
}

export async function isSlugTakenTwigga(
  slug: string,
  exceptChurchId: string,
): Promise<boolean> {
  const indexed = await twiggaGetDocument(SLUG_INDEX, slug);
  if (indexed && !indexed.deletedAt) {
    return String(indexed.churchId) !== exceptChurchId;
  }
  const rows = await twiggaQueryDocuments(SLUG_INDEX, { limit: 200 });
  return rows.some(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.slug ?? r.id) === slug &&
      String(r.fields.churchId) !== exceptChurchId,
  );
}

export async function updateChurchTwigga(ctx: Ctx, body: UpdateChurchBody) {
  const current = await twiggaGetDocument(
    profilePath(ctx.churchId),
    PROFILE_ID,
  );
  const now = new Date().toISOString();
  const next = {
    id: ctx.churchId,
    churchId: ctx.churchId,
    name: body.name ?? String(current?.name ?? ''),
    shortName:
      body.shortName !== undefined
        ? body.shortName
        : asString(current?.shortName),
    displayName:
      body.displayName !== undefined
        ? body.displayName
        : asString(current?.displayName),
    slug: body.slug ?? String(current?.slug ?? ''),
    timezone:
      body.timezone ?? String(current?.timezone ?? 'Africa/Dar_es_Salaam'),
    defaultLocale:
      body.defaultLocale ?? String(current?.defaultLocale ?? 'sw'),
    lifecycleStatus: String(current?.lifecycleStatus ?? 'active'),
    createdAt: String(current?.createdAt ?? now),
    updatedAt: now,
    createdBy: asString(current?.createdBy),
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  const previousSlug = asString(current?.slug);
  churchProfileCache.delete(ctx.churchId);
  await twiggaSetDocument(profilePath(ctx.churchId), PROFILE_ID, next);
  await twiggaSetDocument(CHURCH_INDEX, ctx.churchId, {
    id: ctx.churchId,
    churchId: ctx.churchId,
    name: next.name,
    slug: next.slug,
    timezone: next.timezone,
    defaultLocale: next.defaultLocale,
    lifecycleStatus: next.lifecycleStatus,
    createdAt: next.createdAt,
    updatedAt: next.updatedAt,
    deletedAt: next.deletedAt,
  });
  if (next.slug) {
    await twiggaSetDocument(SLUG_INDEX, next.slug, {
      id: next.slug,
      slug: next.slug,
      churchId: ctx.churchId,
      deletedAt: null,
      updatedAt: now,
    });
  }
  if (previousSlug && previousSlug !== next.slug) {
    await twiggaSetDocument(SLUG_INDEX, previousSlug, {
      id: previousSlug,
      slug: previousSlug,
      churchId: ctx.churchId,
      deletedAt: now,
      updatedAt: now,
    });
  }
}

export async function getChurchSettingsTwigga(ctx: Ctx) {
  const cached = churchSettingsCache.get(ctx.churchId);
  if (cached !== undefined) return cached;
  const fields = await twiggaGetDocument(
    settingsPath(ctx.churchId),
    SETTINGS_ID,
  );
  if (!fields || fields.deletedAt) {
    churchSettingsCache.set(ctx.churchId, null);
    return null;
  }
  if (String(fields.churchId) !== ctx.churchId) {
    churchSettingsCache.set(ctx.churchId, null);
    return null;
  }
  const row = settingsRowFromDoc(fields);
  churchSettingsCache.set(ctx.churchId, row);
  return row;
}

export async function upsertChurchSettingsTwigga(
  ctx: Ctx,
  nextSettings: Record<string, unknown>,
) {
  churchSettingsCache.delete(ctx.churchId);
  const existing = await getChurchSettingsTwigga(ctx);
  const now = new Date().toISOString();
  const id = existing?.id ?? newId();
  await twiggaSetDocument(settingsPath(ctx.churchId), SETTINGS_ID, {
    id,
    churchId: ctx.churchId,
    settings: nextSettings,
    createdAt: existing ? existing.createdAt.toISOString() : now,
    updatedAt: now,
    createdBy: existing?.createdBy ?? ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  churchSettingsCache.delete(ctx.churchId);
  return id;
}
