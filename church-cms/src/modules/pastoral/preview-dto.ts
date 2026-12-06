import { and, eq, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import { churches } from '@/modules/churches/db-schema';
import { events } from '@/modules/events/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { mapPastoralToUnifiedPost } from '@/modules/member-home/post-mappers';
import type { MemberFeedItem } from '@/modules/member-home/feed-types';
import {
  collectAssetIds,
  loadMediaAssetsById,
  mapLinkToMemberMedia,
} from './member-media-dto';
import { resolvePastoralLocalizedFields } from './resolve-translation';
import { churchVenues } from './db-schema';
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

  let authoringUnitName: string | null = null;
  if (row.authoringUnitId) {
    const [unit] = await db
      .select({ name: organisationalUnits.name })
      .from(organisationalUnits)
      .where(
        and(
          eq(organisationalUnits.id, row.authoringUnitId),
          eq(organisationalUnits.churchId, ctx.churchId),
          isNull(organisationalUnits.deletedAt),
        ),
      )
      .limit(1);
    authoringUnitName = unit?.name ?? null;
  }

  const [church] = await db
    .select({ name: churches.name })
    .from(churches)
    .where(and(eq(churches.id, ctx.churchId), isNull(churches.deletedAt)))
    .limit(1);

  let eventLink: { id: string; title: string; href: string } | null = null;
  if (row.eventId) {
    const [event] = await db
      .select({ id: events.id, title: events.title })
      .from(events)
      .where(
        and(
          eq(events.id, row.eventId),
          eq(events.churchId, ctx.churchId),
          isNull(events.deletedAt),
        ),
      )
      .limit(1);
    if (event) {
      eventLink = {
        id: event.id,
        title: event.title,
        href: `/events/${event.id}`,
      };
    }
  }

  let venueLink: {
    id: string;
    name: string;
    addressLine: string | null;
  } | null = null;
  if (row.venueId) {
    const [venue] = await db
      .select({
        id: churchVenues.id,
        name: churchVenues.name,
        addressLine: churchVenues.addressLine,
      })
      .from(churchVenues)
      .where(
        and(
          eq(churchVenues.id, row.venueId),
          eq(churchVenues.churchId, ctx.churchId),
          isNull(churchVenues.deletedAt),
        ),
      )
      .limit(1);
    if (venue) venueLink = venue;
  }

  const tagUnitIds = ministryTags.map((t) => t.organisationalUnitId);
  const tagNames = new Map<string, string>();
  if (tagUnitIds.length > 0) {
    const units = await db
      .select({ id: organisationalUnits.id, name: organisationalUnits.name })
      .from(organisationalUnits)
      .where(
        and(
          eq(organisationalUnits.churchId, ctx.churchId),
          isNull(organisationalUnits.deletedAt),
        ),
      );
    for (const u of units) {
      if (tagUnitIds.includes(u.id)) tagNames.set(u.id, u.name);
    }
  }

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
    authoringUnitName,
    churchName: church?.name ?? null,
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
      event: eventLink,
      venue: venueLink,
      ministryTags: tagUnitIds.map((id) => ({
        id,
        name: tagNames.get(id) ?? id,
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
