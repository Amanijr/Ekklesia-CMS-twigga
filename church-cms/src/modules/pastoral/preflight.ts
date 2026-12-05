import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import { mediaAssets } from '@/modules/platform/db-schema';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { pastoralContentTranslations } from './db-schema';
import { assertCanWritePastoralContent } from './policies';
import * as repo from './repository';

export type PreflightWarningCode =
  | 'no_cover'
  | 'title_truncated'
  | 'summary_truncated'
  | 'image_too_small'
  | 'aspect_mismatch'
  | 'missing_alt_text'
  | 'video_without_poster'
  | 'missing_translation'
  | 'empty_body';

export type PreflightWarning = {
  code: PreflightWarningCode;
  field: string;
  message: string;
};

const TITLE_CARD_MAX = 80;
const SUMMARY_CARD_MAX = 160;

export async function runPastoralPreflight(
  ctx: Ctx,
  contentId: string,
): Promise<{ warnings: PreflightWarning[] }> {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();

  const warnings: PreflightWarning[] = [];
  const media = await repo.listPastoralContentMedia(db, ctx, contentId);
  const cover =
    media.find((m) => m.role === 'cover') ??
    media.find((m) => m.mediaAssetId && m.role !== 'video');

  if (!row.coverMediaId && !cover) {
    warnings.push({
      code: 'no_cover',
      field: 'coverMediaId',
      message: 'Add a cover image so the feed card has a visual.',
    });
  }

  if (row.title.length > TITLE_CARD_MAX) {
    warnings.push({
      code: 'title_truncated',
      field: 'title',
      message: `Title is longer than ~${TITLE_CARD_MAX} characters and may truncate on cards.`,
    });
  }

  if ((row.summary ?? '').length > SUMMARY_CARD_MAX) {
    warnings.push({
      code: 'summary_truncated',
      field: 'summary',
      message: `Summary is longer than ~${SUMMARY_CARD_MAX} characters and may truncate on cards.`,
    });
  }

  const bodyEmpty =
    !(row.body ?? '').trim() &&
    !(row.verseText ?? '').trim() &&
    media.length === 0;
  if (bodyEmpty) {
    warnings.push({
      code: 'empty_body',
      field: 'body',
      message: 'Add body text, a verse, or media before publishing.',
    });
  }

  const imageAssetIds = media
    .filter((m) => m.mediaAssetId && m.role !== 'video' && m.role !== 'audio')
    .map((m) => m.mediaAssetId!)
    .filter(Boolean);
  if (imageAssetIds.length > 0) {
    const assets = await db
      .select({
        id: mediaAssets.id,
        widthPx: mediaAssets.widthPx,
      })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.churchId, ctx.churchId),
          inArray(mediaAssets.id, imageAssetIds),
          isNull(mediaAssets.deletedAt),
        ),
      );
    const byId = new Map(assets.map((a) => [a.id, a]));
    for (const link of media) {
      if (!link.mediaAssetId) continue;
      const asset = byId.get(link.mediaAssetId);
      if (asset && asset.widthPx != null && asset.widthPx < 720) {
        warnings.push({
          code: 'image_too_small',
          field: `media.${link.id}`,
          message: 'An image is under 720px wide and may look soft on cards.',
        });
      }
      if (
        link.role !== 'video' &&
        link.role !== 'audio' &&
        !(link.altText ?? '').trim()
      ) {
        warnings.push({
          code: 'missing_alt_text',
          field: `media.${link.id}.altText`,
          message: 'Add alt text for accessibility.',
        });
      }
    }
  }

  const aspects = media
    .map((m) => m.aspect)
    .filter((a): a is string => Boolean(a));
  if (aspects.length > 1 && new Set(aspects).size > 1) {
    warnings.push({
      code: 'aspect_mismatch',
      field: 'media',
      message: 'Carousel images should share one aspect (from the first item).',
    });
  }

  for (const link of media) {
    const isVideo =
      link.role === 'video' ||
      (link.externalProvider === 'youtube' && Boolean(link.externalId));
    if (isVideo && !link.externalProvider && !link.posterMediaAssetId) {
      warnings.push({
        code: 'video_without_poster',
        field: `media.${link.id}.posterMediaAssetId`,
        message: 'Native video should include a poster frame.',
      });
    }
  }

  const [sw] = await db
    .select({ id: pastoralContentTranslations.id })
    .from(pastoralContentTranslations)
    .where(
      and(
        eq(pastoralContentTranslations.churchId, ctx.churchId),
        eq(pastoralContentTranslations.contentId, contentId),
        eq(pastoralContentTranslations.language, 'sw'),
        isNull(pastoralContentTranslations.deletedAt),
      ),
    )
    .limit(1);
  // Soft signal: if primary is en and no sw translation, warn (church may enable sw).
  if (row.primaryLanguage === 'en' && !sw) {
    warnings.push({
      code: 'missing_translation',
      field: 'translations.sw',
      message: 'Consider adding a Swahili version for members who prefer sw.',
    });
  }

  return { warnings };
}
