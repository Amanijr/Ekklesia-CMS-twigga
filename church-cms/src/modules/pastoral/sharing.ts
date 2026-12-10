import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { withTenantTx } from '@/platform/db/with-tenant';
import {
  forbidden,
  notFound,
  rateLimited,
  validationFailed,
} from '@/platform/errors';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { getChurchById, getChurchSettings } from '@/modules/churches/repository';
import { getMediaStorage } from '@/modules/media/storage';
import { PASTORAL_SHARE_CHANNELS, type PastoralShareChannel } from './constants';
import * as repo from './repository';
import type { RecordPastoralShareEventBody } from './schemas';

const SHARE_RATE_WINDOW_MS = 60 * 60 * 1000;
const SHARE_RATE_MAX = 40;

function appOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
}

function absoluteUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${appOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}

export function pastoralSharePath(contentId: string): string {
  return `/p/${contentId}`;
}

export function pastoralShareUrl(contentId: string): string {
  return absoluteUrl(pastoralSharePath(contentId));
}

/** Public, unauthenticated OG image endpoint (crawler-safe). */
export function pastoralShareOgImagePath(contentId: string): string {
  return `/api/v1/public/pastoral/share-og-image/${contentId}`;
}

export function pastoralShareOgImageUrl(contentId: string): string {
  return absoluteUrl(pastoralShareOgImagePath(contentId));
}

export function buildWhatsAppShareText(churchName: string, url: string): string {
  // Never include post title/body — audience privacy (plan §C / decision 4).
  return `Shared from ${churchName} on Ekklesia ${url}`.trim();
}

export function isPastoralShareChannel(
  value: string,
): value is PastoralShareChannel {
  return (PASTORAL_SHARE_CHANNELS as readonly string[]).includes(value);
}

/** Pure link-guard classification for tests and resolvePastoralShareLink. */
export function classifyShareLinkAccess(input: {
  hasPersonId: boolean;
  content: { id: string; status: string; churchId: string } | null;
  viewerChurchId: string;
  visible: boolean;
  churchName?: string;
}): ShareLinkResolveResult {
  if (!input.hasPersonId) return { status: 'unavailable' };
  if (!input.content || input.content.status !== 'published') {
    return { status: 'not_found' };
  }
  if (input.content.churchId !== input.viewerChurchId) {
    return { status: 'unavailable' };
  }
  if (!input.visible) return { status: 'unavailable' };
  return {
    status: 'ok',
    readerHref: `/spiritual-growth/${input.content.id}`,
    churchName: input.churchName ?? 'Church',
    shareUrl: pastoralShareUrl(input.content.id),
  };
}

/** Public OG payload — church branding only; never post content fields. */
export type PastoralShareOpenGraph = {
  churchId: string;
  churchName: string;
  title: string;
  description: string;
  imageUrl: string;
  url: string;
};

type ShareOgRow = {
  churchId: string;
  churchName: string;
  logoMediaId: string | null;
};

async function loadShareOgRow(
  contentId: string,
): Promise<ShareOgRow | null> {
  
    const { loadShareOgRowTwigga } = await import('./share-twigga');
    return loadShareOgRowTwigga(contentId);
}

export async function getPastoralShareOpenGraph(
  contentId: string,
): Promise<PastoralShareOpenGraph | null> {
  const row = await loadShareOgRow(contentId);
  if (!row) return null;

  return {
    churchId: row.churchId,
    churchName: row.churchName,
    title: row.churchName,
    description: `Shared from ${row.churchName} on Ekklesia`,
    // Always the public OG image route — never auth-gated /api/v1/media/*.
    imageUrl: pastoralShareOgImageUrl(contentId),
    url: pastoralShareUrl(contentId),
  };
}

/**
 * Resolve crawler-safe OG image bytes for a published share link.
 * Serves the church logo when present; otherwise the HTTP layer redirects to
 * the public brand mark. Never reads post media.
 */
export async function getPastoralShareOgImage(
  contentId: string,
): Promise<
  | { kind: 'logo'; bytes: Buffer; contentType: string }
  | { kind: 'fallback' }
  | { kind: 'missing' }
> {
  const row = await loadShareOgRow(contentId);
  if (!row) return { kind: 'missing' };
  if (!row.logoMediaId) return { kind: 'fallback' };

  
    const { getShareOgMediaTwigga } = await import('./share-twigga');
    const asset = await getShareOgMediaTwigga(row.churchId, row.logoMediaId);
    if (!asset?.storageKey) return { kind: 'fallback' };
    const contentType = (asset.contentType || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/')) {
      return { kind: 'fallback' };
    }
    try {
      const bytes = await getMediaStorage().get(asset.storageKey);
      return {
        kind: 'logo',
        bytes,
        contentType: asset.contentType || 'image/png',
      };
    } catch {
      return { kind: 'fallback' };
    }
}

export type ShareLinkResolveResult =
  | { status: 'ok'; readerHref: string; churchName: string; shareUrl: string }
  | { status: 'unavailable' }
  | { status: 'not_found' };

export async function resolvePastoralShareLink(
  ctx: Ctx,
  contentId: string,
): Promise<ShareLinkResolveResult> {
  if (!ctx.actor.personId) throw forbidden();
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);

  // Tenant-scoped get returns null for other churches → treat as unavailable
  // (do not leak existence across churches).
  const visible =
    row != null &&
    (await repo.isPastoralVisibleToMember(
      db,
      ctx,
      ctx.actor.personId,
      contentId,
    ));

  const classified = classifyShareLinkAccess({
    hasPersonId: true,
    content: row
      ? { id: row.id, status: row.status, churchId: row.churchId }
      : null,
    viewerChurchId: ctx.churchId,
    visible: Boolean(visible),
  });

  if (classified.status !== 'ok') {
    // Cross-tenant miss looks like null content → unavailable (not not_found).
    if (!row) return { status: 'unavailable' };
    return classified;
  }

  const church = await getChurchById(db, ctx.churchId);
  return {
    status: 'ok',
    readerHref: `/spiritual-growth/${contentId}`,
    churchName: church?.name ?? 'Church',
    shareUrl: pastoralShareUrl(contentId),
  };
}

async function assertShareRateAllowed(
  ctx: Ctx,
  personId: string,
  contentId: string,
): Promise<void> {
  const since = new Date(Date.now() - SHARE_RATE_WINDOW_MS);
  
    const share = await import('./share-twigga');
    const total = await share.countRecentShareActionsTwigga(
      ctx,
      personId,
      contentId,
      since,
    );
    if (total >= SHARE_RATE_MAX) {
      throw rateLimited('Too many share actions. Try again later.');
    }
    await share.insertShareRateLimitTwigga(ctx, personId, contentId);
    return;
}

export async function recordPastoralShareEvent(
  ctx: Ctx,
  contentId: string,
  body: RecordPastoralShareEventBody,
) {
  if (!ctx.actor.personId) throw forbidden();
  if (!isPastoralShareChannel(body.channel)) {
    throw validationFailed([
      {
        field: 'channel',
        code: 'invalid',
        message: 'channel must be copy_link, whatsapp, or native',
      },
    ]);
  }

  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row || row.status !== 'published') throw notFound();
  if (!row.shareEnabled) {
    throw forbidden('Sharing is turned off for this post.');
  }

  const visible = await repo.isPastoralVisibleToMember(
    db,
    ctx,
    ctx.actor.personId,
    contentId,
  );
  if (!visible) throw notFound();

  await assertShareRateAllowed(ctx, ctx.actor.personId, contentId);

  const id = newId();
  const { insertShareEventTwigga } = await import('./share-twigga');
    await insertShareEventTwigga(ctx, contentId, body.channel);

  const church = await getChurchById(db, ctx.churchId);
  const churchName = church?.name ?? 'Church';
  const shareUrl = pastoralShareUrl(contentId);

  return {
    ok: true as const,
    channel: body.channel,
    shareUrl,
    churchName,
    whatsappText: buildWhatsAppShareText(churchName, shareUrl),
    // Explicit: analytics event row has no person column.
    storesPerson: false as const,
  };
}

export async function getShareSheetContext(ctx: Ctx, contentId: string) {
  if (!ctx.actor.personId) throw forbidden();
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row || row.status !== 'published') throw notFound();

  const visible = await repo.isPastoralVisibleToMember(
    db,
    ctx,
    ctx.actor.personId,
    contentId,
  );
  if (!visible) throw notFound();

  const church = await getChurchById(db, ctx.churchId);
  const settings = await getChurchSettings(db, ctx);
  const logoId = readLogoMediaId(
    (settings?.settings as Record<string, unknown> | undefined) ?? null,
  );

  const churchName = church?.name ?? 'Church';
  const shareUrl = pastoralShareUrl(contentId);

  return {
    contentId,
    shareEnabled: Boolean(row.shareEnabled),
    churchName,
    shareUrl,
    sharePath: pastoralSharePath(contentId),
    whatsappText: buildWhatsAppShareText(churchName, shareUrl),
    logoUrl: churchLogoContentUrl(logoId),
  };
}

/** Pure helpers for tests — OG must never include content fields. */
export function assertOpenGraphHasNoContentLeak(
  og: {
    title: string;
    description: string;
    imageUrl: string;
  },
  forbiddenSnippets: string[],
): void {
  const blob = `${og.title}\n${og.description}\n${og.imageUrl}`.toLowerCase();
  for (const snippet of forbiddenSnippets) {
    if (snippet && blob.includes(snippet.toLowerCase())) {
      throw new Error(`OG leaked content snippet: ${snippet}`);
    }
  }
}
