import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import {
  listPublishedPastoralForMember,
  promoteDueScheduledPastoral,
} from '@/modules/pastoral/repository';
import {
  churchVenues,
  memberSpiritualBookmarks,
  pastoralContentAudiences,
  pastoralContentComments,
  pastoralContentMedia,
  pastoralContentMinistryTags,
  pastoralContentReactions,
  pastoralContentTranslations,
} from '@/modules/pastoral/db-schema';
import { events } from '@/modules/events/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { churches, churchSettings } from '@/modules/churches/db-schema';
import { resolvePastoralLocalizedFields } from '@/modules/pastoral/resolve-translation';
import { listAnnouncements } from '@/modules/messaging';
import type { MemberFeedItem, MemberFeedPage, MemberPostMedia } from './feed-types';
import {
  collectAssetIds,
  loadMediaAssetsById,
  mapLinkToMemberMedia,
} from '@/modules/pastoral/member-media-dto';
import {
  mapAnnouncementToUnifiedPost,
  mapMemberPostToUnifiedPost,
  mapPastoralToUnifiedPost,
} from './post-mappers';
import { people } from '@/modules/people/db-schema';
import {
  listPublishedMemberPostMedia,
  listPublishedMemberPostsForFeed,
  readMemberPostsSettings,
} from '@/modules/member-posts';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function encodeCursor(item: MemberFeedItem): string {
  return Buffer.from(
    JSON.stringify({
      at: item.publishedAt,
      source: item.source,
      id: item.sourceId,
    }),
    'utf8',
  ).toString('base64url');
}

function decodeCursor(raw: string | undefined): {
  at: string;
  source: string;
  id: string;
} | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as { at?: string; source?: string; id?: string };
    if (
      typeof parsed.at === 'string' &&
      typeof parsed.source === 'string' &&
      typeof parsed.id === 'string'
    ) {
      return { at: parsed.at, source: parsed.source, id: parsed.id };
    }
  } catch {
    /* ignore */
  }
  return null;
}

function sortKey(item: MemberFeedItem): string {
  return `${item.publishedAt}\0${item.source}\0${item.sourceId}`;
}

function isBeforeCursor(
  item: MemberFeedItem,
  cursor: { at: string; source: string; id: string },
): boolean {
  const a = sortKey(item);
  const b = `${cursor.at}\0${cursor.source}\0${cursor.id}`;
  return a < b;
}

async function loadPastoralEnrichment(
  ctx: Ctx,
  contentIds: string[],
  personId: string,
  rows: Array<{
    id: string;
    authoringUnitId: string | null;
    eventId: string | null;
    venueId: string | null;
  }>,
) {
  const db = getDb();
  if (contentIds.length === 0) {
    const [churchRow, settingsRow] = await Promise.all([
      db
        .select({ name: churches.name })
        .from(churches)
        .where(and(eq(churches.id, ctx.churchId), isNull(churches.deletedAt)))
        .limit(1),
      db
        .select({ settings: churchSettings.settings })
        .from(churchSettings)
        .where(eq(churchSettings.churchId, ctx.churchId))
        .limit(1),
    ]);
    return {
      mediaByContent: new Map<string, MemberPostMedia[]>(),
      audiencesByContent: new Map<
        string,
        Array<{ audienceType: string; organisationalUnitId: string | null }>
      >(),
      reactionTotals: new Map<string, number>(),
      commentTotals: new Map<string, number>(),
      myReactions: new Map<string, string>(),
      savedIds: new Set<string>(),
      translationsByContent: new Map<
        string,
        {
          language: string;
          title: string;
          summary: string | null;
          body: string | null;
          verseText: string | null;
        }
      >(),
      unitNameById: new Map<string, string>(),
      eventById: new Map<string, { id: string; title: string }>(),
      venueById: new Map<
        string,
        { id: string; name: string; addressLine: string | null }
      >(),
      ministryTagsByContent: new Map<
        string,
        Array<{ id: string; name: string }>
      >(),
      churchName: churchRow[0]?.name ?? null,
      churchLogoUrl: churchLogoContentUrl(
        readLogoMediaId(
          (settingsRow[0]?.settings as Record<string, unknown> | undefined) ??
            {},
        ),
      ),
    };
  }

  const unitIds = [
    ...new Set(
      rows
        .map((r) => r.authoringUnitId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const eventIds = [
    ...new Set(
      rows.map((r) => r.eventId).filter((id): id is string => Boolean(id)),
    ),
  ];
  const venueIds = [
    ...new Set(
      rows.map((r) => r.venueId).filter((id): id is string => Boolean(id)),
    ),
  ];

  const [
    mediaRows,
    audienceRows,
    reactionRows,
    commentRows,
    mineRows,
    bookmarkRows,
    translationRows,
    tagRows,
    unitRows,
    eventRows,
    venueRows,
    churchRow,
    settingsRow,
  ] = await Promise.all([
      db
        .select()
        .from(pastoralContentMedia)
        .where(
          and(
            eq(pastoralContentMedia.churchId, ctx.churchId),
            inArray(pastoralContentMedia.contentId, contentIds),
            isNull(pastoralContentMedia.deletedAt),
          ),
        ),
      db
        .select()
        .from(pastoralContentAudiences)
        .where(
          and(
            eq(pastoralContentAudiences.churchId, ctx.churchId),
            inArray(pastoralContentAudiences.contentId, contentIds),
            isNull(pastoralContentAudiences.deletedAt),
          ),
        ),
      db
        .select({
          contentId: pastoralContentReactions.contentId,
          total: count(),
        })
        .from(pastoralContentReactions)
        .where(
          and(
            eq(pastoralContentReactions.churchId, ctx.churchId),
            inArray(pastoralContentReactions.contentId, contentIds),
            isNull(pastoralContentReactions.deletedAt),
          ),
        )
        .groupBy(pastoralContentReactions.contentId),
      db
        .select({
          contentId: pastoralContentComments.contentId,
          total: count(),
        })
        .from(pastoralContentComments)
        .where(
          and(
            eq(pastoralContentComments.churchId, ctx.churchId),
            inArray(pastoralContentComments.contentId, contentIds),
            eq(pastoralContentComments.status, 'visible'),
            isNull(pastoralContentComments.deletedAt),
          ),
        )
        .groupBy(pastoralContentComments.contentId),
      db
        .select({
          contentId: pastoralContentReactions.contentId,
          reactionCode: pastoralContentReactions.reactionCode,
        })
        .from(pastoralContentReactions)
        .where(
          and(
            eq(pastoralContentReactions.churchId, ctx.churchId),
            inArray(pastoralContentReactions.contentId, contentIds),
            eq(pastoralContentReactions.personId, personId),
            isNull(pastoralContentReactions.deletedAt),
          ),
        ),
      db
        .select({ contentId: memberSpiritualBookmarks.contentId })
        .from(memberSpiritualBookmarks)
        .where(
          and(
            eq(memberSpiritualBookmarks.churchId, ctx.churchId),
            eq(memberSpiritualBookmarks.personId, personId),
            inArray(memberSpiritualBookmarks.contentId, contentIds),
            isNull(memberSpiritualBookmarks.deletedAt),
          ),
        ),
      db
        .select()
        .from(pastoralContentTranslations)
        .where(
          and(
            eq(pastoralContentTranslations.churchId, ctx.churchId),
            inArray(pastoralContentTranslations.contentId, contentIds),
            isNull(pastoralContentTranslations.deletedAt),
          ),
        ),
      db
        .select({
          contentId: pastoralContentMinistryTags.contentId,
          unitId: pastoralContentMinistryTags.organisationalUnitId,
        })
        .from(pastoralContentMinistryTags)
        .where(
          and(
            eq(pastoralContentMinistryTags.churchId, ctx.churchId),
            inArray(pastoralContentMinistryTags.contentId, contentIds),
            isNull(pastoralContentMinistryTags.deletedAt),
          ),
        ),
      unitIds.length
        ? db
            .select({
              id: organisationalUnits.id,
              name: organisationalUnits.name,
            })
            .from(organisationalUnits)
            .where(
              and(
                eq(organisationalUnits.churchId, ctx.churchId),
                inArray(organisationalUnits.id, unitIds),
                isNull(organisationalUnits.deletedAt),
              ),
            )
        : Promise.resolve([] as Array<{ id: string; name: string }>),
      eventIds.length
        ? db
            .select({ id: events.id, title: events.title })
            .from(events)
            .where(
              and(
                eq(events.churchId, ctx.churchId),
                inArray(events.id, eventIds),
                isNull(events.deletedAt),
              ),
            )
        : Promise.resolve([] as Array<{ id: string; title: string }>),
      venueIds.length
        ? db
            .select({
              id: churchVenues.id,
              name: churchVenues.name,
              addressLine: churchVenues.addressLine,
            })
            .from(churchVenues)
            .where(
              and(
                eq(churchVenues.churchId, ctx.churchId),
                inArray(churchVenues.id, venueIds),
                isNull(churchVenues.deletedAt),
              ),
            )
        : Promise.resolve(
            [] as Array<{
              id: string;
              name: string;
              addressLine: string | null;
            }>,
          ),
      db
        .select({ name: churches.name })
        .from(churches)
        .where(and(eq(churches.id, ctx.churchId), isNull(churches.deletedAt)))
        .limit(1),
      db
        .select({ settings: churchSettings.settings })
        .from(churchSettings)
        .where(eq(churchSettings.churchId, ctx.churchId))
        .limit(1),
    ]);

  const assets = await loadMediaAssetsById(
    db,
    ctx,
    collectAssetIds(mediaRows),
  );

  const mediaByContent = new Map<string, MemberPostMedia[]>();
  for (const link of mediaRows) {
    const mapped = mapLinkToMemberMedia(link, assets);
    if (!mapped) continue;
    const list = mediaByContent.get(link.contentId) ?? [];
    list.push(mapped);
    mediaByContent.set(link.contentId, list);
  }

  const audiencesByContent = new Map<
    string,
    Array<{ audienceType: string; organisationalUnitId: string | null }>
  >();
  for (const row of audienceRows) {
    const list = audiencesByContent.get(row.contentId) ?? [];
    list.push({
      audienceType: row.audienceType,
      organisationalUnitId: row.organisationalUnitId,
    });
    audiencesByContent.set(row.contentId, list);
  }

  const unitNameById = new Map(unitRows.map((u) => [u.id, u.name]));
  const tagUnitIds = [
    ...new Set(
      tagRows
        .map((t) => t.unitId)
        .filter((id) => id && !unitNameById.has(id)),
    ),
  ];
  if (tagUnitIds.length > 0) {
    const moreUnits = await db
      .select({
        id: organisationalUnits.id,
        name: organisationalUnits.name,
      })
      .from(organisationalUnits)
      .where(
        and(
          eq(organisationalUnits.churchId, ctx.churchId),
          inArray(organisationalUnits.id, tagUnitIds),
          isNull(organisationalUnits.deletedAt),
        ),
      );
    for (const u of moreUnits) unitNameById.set(u.id, u.name);
  }

  const translationsByContent = new Map<
    string,
    {
      language: string;
      title: string;
      summary: string | null;
      body: string | null;
      verseText: string | null;
    }
  >();
  for (const tr of translationRows) {
    if (tr.language !== 'sw') continue;
    translationsByContent.set(tr.contentId, {
      language: tr.language,
      title: tr.title,
      summary: tr.summary,
      body: tr.body,
      verseText: tr.verseText,
    });
  }

  const ministryTagsByContent = new Map<
    string,
    Array<{ id: string; name: string }>
  >();
  for (const tag of tagRows) {
    const list = ministryTagsByContent.get(tag.contentId) ?? [];
    list.push({
      id: tag.unitId,
      name: unitNameById.get(tag.unitId) ?? tag.unitId,
    });
    ministryTagsByContent.set(tag.contentId, list);
  }

  return {
    mediaByContent,
    audiencesByContent,
    reactionTotals: new Map(
      reactionRows.map((r) => [r.contentId, Number(r.total)]),
    ),
    commentTotals: new Map(
      commentRows.map((r) => [r.contentId, Number(r.total)]),
    ),
    myReactions: new Map(
      mineRows.map((r) => [r.contentId, r.reactionCode]),
    ),
    savedIds: new Set(bookmarkRows.map((r) => r.contentId)),
    translationsByContent,
    unitNameById,
    eventById: new Map(eventRows.map((e) => [e.id, e])),
    venueById: new Map(venueRows.map((v) => [v.id, v])),
    ministryTagsByContent,
    churchName: churchRow[0]?.name ?? null,
    churchLogoUrl: churchLogoContentUrl(
      readLogoMediaId(
        (settingsRow[0]?.settings as Record<string, unknown> | undefined) ??
          {},
      ),
    ),
  };
}

/**
 * Aggregated member feed as unified Posts:
 * published pastoral (showInHome) + announcements.
 */
export async function listMemberFeed(
  ctx: Ctx,
  query: { limit?: number; cursor?: string } = {},
): Promise<MemberFeedPage> {
  if (!ctx.churchId) throw notFound();
  const personId = ctx.actor.personId;
  if (!personId) {
    return { items: [], nextCursor: null };
  }

  const limit = Math.min(
    Math.max(query.limit ?? DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );
  const cursor = decodeCursor(query.cursor);
  const db = getDb();

  const promoted = await promoteDueScheduledPastoral(db, ctx);
  if (promoted.length > 0) {
    const { recordPublicationNotice } = await import(
      '@/modules/pastoral/notices'
    );
    for (const row of promoted) {
      void recordPublicationNotice(ctx, row).catch(() => undefined);
    }
  }

  const candidates: MemberFeedItem[] = [];
  let pastoralRows: Awaited<
    ReturnType<typeof listPublishedPastoralForMember>
  > = [];

  try {
    pastoralRows = await listPublishedPastoralForMember(db, ctx, personId, {
      showInHome: true,
      limit: 50,
    });
  } catch {
    /* feed degrades without pastoral */
  }

  const enrichment = await loadPastoralEnrichment(
    ctx,
    pastoralRows.map((r) => r.id),
    personId,
    pastoralRows,
  );

  const locale = ctx.locale ?? 'en';

  for (const row of pastoralRows) {
    const localized = resolvePastoralLocalizedFields(
      {
        title: row.title,
        summary: row.summary,
        body: row.body,
        verseText: row.verseText,
        primaryLanguage: row.primaryLanguage,
      },
      enrichment.translationsByContent.get(row.id),
      locale,
    );
    const event = row.eventId
      ? enrichment.eventById.get(row.eventId)
      : undefined;
    const venue = row.venueId
      ? enrichment.venueById.get(row.venueId)
      : undefined;
    candidates.push(
      mapPastoralToUnifiedPost({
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
        publishedAt: row.publishedAt,
        editedAt: row.editedAt,
        createdAt: row.createdAt,
        showInHome: row.showInHome,
        showInSpiritualGrowth: row.showInSpiritualGrowth,
        reactionsEnabled: row.reactionsEnabled,
        commentsEnabled: row.commentsEnabled,
        repliesEnabled: row.repliesEnabled,
        shareEnabled: row.shareEnabled,
        authoringUnitId: row.authoringUnitId,
        authoringUnitName: row.authoringUnitId
          ? enrichment.unitNameById.get(row.authoringUnitId) ?? null
          : null,
        churchName: enrichment.churchName,
        churchLogoUrl: enrichment.churchLogoUrl,
        audiences: enrichment.audiencesByContent.get(row.id),
        media: enrichment.mediaByContent.get(row.id),
        engagement: {
          reactionTotal: enrichment.reactionTotals.get(row.id) ?? 0,
          commentTotal: enrichment.commentTotals.get(row.id) ?? 0,
          myReaction: enrichment.myReactions.get(row.id) ?? null,
          saved: enrichment.savedIds.has(row.id),
          showCounts: true,
        },
        links: {
          event: event
            ? {
                id: event.id,
                title: event.title,
                href: `/events/${event.id}`,
              }
            : null,
          venue: venue
            ? {
                id: venue.id,
                name: venue.name,
                addressLine: venue.addressLine,
              }
            : null,
          ministryTags: enrichment.ministryTagsByContent.get(row.id) ?? [],
        },
      }),
    );
  }

  try {
    const listed = await listAnnouncements(ctx);
    for (const a of listed.data) {
      if (a.status !== 'published' || !a.publishedAt) continue;
      candidates.push(
        mapAnnouncementToUnifiedPost({
          id: a.id,
          title: a.title,
          body: a.body,
          publishedAt: a.publishedAt,
          churchName: enrichment.churchName,
          churchLogoUrl: enrichment.churchLogoUrl,
          audiences: a.audiences?.map((aud) => ({
            audienceType: aud.audienceType,
            organisationalUnitId: aud.organisationalUnitId,
          })),
        }),
      );
    }
  } catch {
    /* feed degrades without announcements */
  }

  try {
    const memberPostsSettings = await readMemberPostsSettings(ctx);
    if (memberPostsSettings.enabled) {
      const rows = await listPublishedMemberPostsForFeed(ctx, 40);
      const mediaRows = await listPublishedMemberPostMedia(
        ctx,
        rows.map((r) => r.id),
      );
      const mediaByPost = new Map<string, typeof mediaRows>();
      for (const m of mediaRows) {
        const list = mediaByPost.get(m.postId) ?? [];
        list.push(m);
        mediaByPost.set(m.postId, list);
      }

      const personIds = [...new Set(rows.map((r) => r.personId))];
      const nameById = new Map<string, string>();
      if (personIds.length > 0) {
        const nameRows = await db
          .select({ id: people.id, displayName: people.displayName })
          .from(people)
          .where(and(inArray(people.id, personIds), isNull(people.deletedAt)));
        for (const p of nameRows) {
          nameById.set(p.id, p.displayName);
        }
      }

      for (const row of rows) {
        const postMedia = (mediaByPost.get(row.id) ?? [])
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((m) => {
            const assetId = m.mediaAssetId;
            return {
              id: m.id,
              mediaAssetId: assetId,
              role: 'attachment',
              url: `/api/v1/media/${assetId}/content?size=card`,
              kind: 'image' as const,
              contentType: 'image/webp',
              altText: m.altText,
              variants: {
                thumb: `/api/v1/media/${assetId}/content?size=thumb`,
                card: `/api/v1/media/${assetId}/content?size=card`,
                full: `/api/v1/media/${assetId}/content?size=full`,
              },
            };
          });
        candidates.push(
          mapMemberPostToUnifiedPost({
            id: row.id,
            body: row.body,
            publishedAt: row.publishedAt,
            editedAt: row.editedAt,
            displayName: nameById.get(row.personId) ?? null,
            media: postMedia,
            engagement: {
              reactionTotal: 0,
              commentTotal: 0,
              myReaction: null,
              saved: false,
              showCounts: false,
            },
          }),
        );
      }
    }
  } catch {
    /* feed degrades without member posts */
  }

  candidates.sort((a, b) => {
    const byTime = b.publishedAt.localeCompare(a.publishedAt);
    if (byTime !== 0) return byTime;
    const bySource = a.source.localeCompare(b.source);
    if (bySource !== 0) return bySource;
    return b.sourceId.localeCompare(a.sourceId);
  });

  const filtered = cursor
    ? candidates.filter((item) => isBeforeCursor(item, cursor))
    : candidates;

  const page = filtered.slice(0, limit);
  const nextCursor =
    filtered.length > limit && page.length > 0
      ? encodeCursor(page[page.length - 1]!)
      : null;

  return { items: page, nextCursor };
}
