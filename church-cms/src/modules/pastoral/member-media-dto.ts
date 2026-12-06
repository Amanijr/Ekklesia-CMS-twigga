import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '@/platform/db/client';
import type { Ctx } from '@/platform/auth';
import { mediaAssets } from '@/modules/platform/db-schema';
import { youtubeEmbedUrl, youtubeThumbnailUrl } from './external-video';

/** Enriched media shape shared by feed + member reader (Phase B1). */
export type EnrichedPastoralMedia = {
  id: string;
  mediaAssetId: string | null;
  role: string;
  url: string;
  kind: 'image' | 'audio' | 'video' | 'document' | 'other';
  contentType: string | null;
  variants?: {
    thumb: string;
    card: string;
    full: string;
  } | null;
  blurDataUrl?: string | null;
  altText?: string | null;
  aspect?: '16:9' | '4:5' | '1:1' | null;
  focal?: { x: number; y: number } | null;
  posterUrl?: string | null;
  durationSeconds?: number | null;
  external?: {
    provider: string;
    id: string;
    url: string | null;
  } | null;
};

type LinkRow = {
  id: string;
  mediaAssetId: string | null;
  role: string;
  altText: string | null;
  aspect: string | null;
  focalX: string | null;
  focalY: string | null;
  posterMediaAssetId: string | null;
  externalProvider: string | null;
  externalUrl: string | null;
  externalId: string | null;
};

export type AssetRow = {
  id: string;
  contentType: string | null;
  kind: string;
  durationSeconds: number | null;
  originalFileName: string | null;
  metadata: Record<string, unknown> | null;
};

function asAspect(value: string | null): EnrichedPastoralMedia['aspect'] {
  if (value === '16:9' || value === '4:5' || value === '1:1') return value;
  return null;
}

function variantUrls(
  assetId: string,
  metadata: Record<string, unknown> | null,
): EnrichedPastoralMedia['variants'] {
  const variants = metadata?.variants;
  if (!variants || typeof variants !== 'object' || Array.isArray(variants)) {
    return null;
  }
  const v = variants as Record<string, unknown>;
  if (
    typeof v.thumb !== 'string' ||
    typeof v.card !== 'string' ||
    typeof v.full !== 'string'
  ) {
    return null;
  }
  return {
    thumb: `/api/v1/media/${assetId}/content?size=thumb`,
    card: `/api/v1/media/${assetId}/content?size=card`,
    full: `/api/v1/media/${assetId}/content?size=full`,
  };
}

function blurFromMeta(
  metadata: Record<string, unknown> | null,
): string | null {
  const blur = metadata?.blurDataUrl;
  return typeof blur === 'string' ? blur : null;
}

export async function loadMediaAssetsById(
  db: Db,
  ctx: Ctx,
  ids: string[],
): Promise<Map<string, AssetRow>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, AssetRow>();
  if (unique.length === 0) return map;
  const rows = await db
    .select({
      id: mediaAssets.id,
      contentType: mediaAssets.contentType,
      kind: mediaAssets.kind,
      durationSeconds: mediaAssets.durationSeconds,
      originalFileName: mediaAssets.originalFileName,
      metadata: mediaAssets.metadata,
    })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.churchId, ctx.churchId),
        inArray(mediaAssets.id, unique),
        isNull(mediaAssets.deletedAt),
      ),
    );
  for (const row of rows) {
    map.set(row.id, {
      id: row.id,
      contentType: row.contentType,
      kind: row.kind,
      durationSeconds: row.durationSeconds,
      originalFileName: row.originalFileName,
      metadata: (row.metadata as Record<string, unknown> | null) ?? {},
    });
  }
  return map;
}

export function mapLinkToMemberMedia(
  link: LinkRow,
  assets: Map<string, AssetRow>,
): EnrichedPastoralMedia | null {
  if (link.externalProvider === 'youtube' && link.externalId) {
    return {
      id: link.id,
      mediaAssetId: link.mediaAssetId,
      role: link.role || 'video',
      url: youtubeEmbedUrl(link.externalId),
      kind: 'video',
      contentType: 'video/youtube',
      altText: link.altText,
      aspect: asAspect(link.aspect) ?? '16:9',
      focal:
        link.focalX != null && link.focalY != null
          ? { x: Number(link.focalX), y: Number(link.focalY) }
          : null,
      posterUrl: youtubeThumbnailUrl(link.externalId),
      durationSeconds: null,
      external: {
        provider: 'youtube',
        id: link.externalId,
        url: link.externalUrl,
      },
      variants: null,
      blurDataUrl: null,
    };
  }

  if (!link.mediaAssetId) return null;
  const asset = assets.get(link.mediaAssetId);
  const contentType = asset?.contentType ?? null;
  const meta = asset?.metadata ?? null;

  let kind: EnrichedPastoralMedia['kind'] = 'other';
  const ct = (contentType ?? '').toLowerCase();
  if (ct.startsWith('image/') || link.role === 'cover') kind = 'image';
  else if (ct.startsWith('audio/') || link.role === 'audio') kind = 'audio';
  else if (ct.startsWith('video/') || link.role === 'video') kind = 'video';
  else if (link.role === 'document' || link.role === 'attachment') {
    kind = 'document';
  }

  return {
    id: link.id,
    mediaAssetId: link.mediaAssetId,
    role: link.role,
    url: `/api/v1/media/${link.mediaAssetId}/content`,
    kind,
    contentType,
    variants: variantUrls(link.mediaAssetId, meta),
    blurDataUrl: blurFromMeta(meta),
    altText: link.altText,
    aspect: asAspect(link.aspect),
    focal:
      link.focalX != null && link.focalY != null
        ? { x: Number(link.focalX), y: Number(link.focalY) }
        : null,
    posterUrl: link.posterMediaAssetId
      ? `/api/v1/media/${link.posterMediaAssetId}/content?size=card`
      : null,
    durationSeconds: asset?.durationSeconds ?? null,
    external: null,
  };
}

export function collectAssetIds(links: LinkRow[]): string[] {
  const ids: string[] = [];
  for (const link of links) {
    if (link.mediaAssetId) ids.push(link.mediaAssetId);
    if (link.posterMediaAssetId) ids.push(link.posterMediaAssetId);
  }
  return ids;
}
