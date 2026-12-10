import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import { mapPastoralToUnifiedPost } from '@/modules/member-home/post-mappers';
import type { MemberFeedItem } from '@/modules/member-home/feed-types';
import {
  collectAssetIds,
  loadMediaAssetsById,
  mapLinkToMemberMedia,
} from './member-media-dto';
import { resolvePastoralLocalizedFields } from './resolve-translation';
import { assertCanReadPastoralContent } from './policies';
import * as repo from './repository';

/**
 * Staff preview DTO — same mapper as the member feed, for any content status.
 * Locale selects translation with fallback to primary.
 */
export async function getPastoralPreviewDto(
  ctx: Ctx,
  contentId: string,
  locale: 'en' | 'sw' = 'en',
): Promise<
  MemberFeedItem & {
    body: string | null;
    verseText: string | null;
    bibleTranslation: string | null;
    speakerName: string | null;
    sermonDate: string | null;
    scriptureReferences: string[];
    prayerPoints: string[];
    reflectionQuestions: string[];
  }
> {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();

  const [audiences, mediaLinks, translations, ministryTags] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, contentId),
    repo.listPastoralContentMedia(db, ctx, contentId),
    repo.listPastoralContentTranslations(db, ctx, contentId),
    repo.listPastoralContentMinistryTags(db, ctx, contentId),
  ]);

  const assets = await loadMediaAssetsById(
    db,
    ctx,
    collectAssetIds(mediaLinks),
  );
  const media = [];
  for (const link of mediaLinks) {
    const mapped = mapLinkToMemberMedia(link, assets);
    if (mapped) media.push(mapped);
  }

  const sw = translations.find((t) => t.language === 'sw');
  const localized = resolvePastoralLocalizedFields(
    {
      title: row.title,
      summary: row.summary,
      body: row.body,
      verseText: row.verseText,
      primaryLanguage: row.primaryLanguage,
    },
    sw,
    locale,
  );

  const { loadPreviewNamesTwigga } = await import('./studio-twigga');
  const names = await loadPreviewNamesTwigga(ctx, {
    authoringUnitId: row.authoringUnitId,
    eventId: row.eventId,
    venueId: row.venueId,
    tagUnitIds: ministryTags.map((t) => t.organisationalUnitId),
  });
  const post = mapPastoralToUnifiedPost({
    id: row.id,
    contentType: row.contentType,
    title: localized.title,
    summary: localized.summary,
    body: localized.body,
    verseText: localized.verseText,
    authorLabel: row.authorLabel,
    speakerName: row.speakerName,
    coverMediaId: row.coverMediaId,
    textBackgroundId: row.textBackgroundId,
    publishedAt: row.publishedAt ?? row.createdAt,
    editedAt: row.editedAt,
    createdAt: row.createdAt,
    showInHome: row.showInHome,
    showInSpiritualGrowth: row.showInSpiritualGrowth,
    reactionsEnabled: row.reactionsEnabled,
    commentsEnabled: row.commentsEnabled,
    repliesEnabled: row.repliesEnabled,
    shareEnabled: row.shareEnabled,
    authoringUnitId: row.authoringUnitId,
    authoringUnitName: names.authoringUnitName,
    churchName: names.churchName,
    audiences: audiences.map((a) => ({
      audienceType: a.audienceType,
      organisationalUnitId: a.organisationalUnitId,
    })),
    media,
    engagement: {
      reactionTotal: 0,
      commentTotal: 0,
      myReaction: null,
      saved: false,
      showCounts: true,
    },
    links: {
      event: names.event,
      venue: names.venue,
      ministryTags: ministryTags.map((t) => ({
        id: t.organisationalUnitId,
        name: names.tagNames.get(t.organisationalUnitId) ?? t.organisationalUnitId,
      })),
    },
  });
  return {
    ...post,
    body: localized.body,
    verseText: localized.verseText,
    bibleTranslation: row.bibleTranslation,
    speakerName: row.speakerName,
    sermonDate: row.sermonDate,
    scriptureReferences: (row.scriptureReferences as string[]) ?? [],
    prayerPoints: (row.prayerPoints as string[]) ?? [],
    reflectionQuestions: (row.reflectionQuestions as string[]) ?? [],
  };
}
