import type { Ctx } from '@/platform/auth';
import { ensureChurchQueryIndexes } from '@/platform/twigga/indexes';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import {
  listPublishedPastoralDocsVisibleToMember,
  promoteDueScheduledPastoral,
} from '@/modules/pastoral/repository';
import {
  audienceRowsFromDoc,
  contentRowFromDoc,
  mediaRowsFromDoc,
  ministryTagRowsFromDoc,
  translationRowsFromDoc,
  type PastoralContentDoc,
} from '@/modules/pastoral/repository-twigga';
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
import {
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
  pastoralDocs: PastoralContentDoc[],
  personId: string,
) {
  const db = getDb();
  return loadPastoralEnrichmentOnTwigga(ctx, pastoralDocs, personId, db);
}

async function loadPastoralEnrichmentOnTwigga(
  ctx: Ctx,
  pastoralDocs: PastoralContentDoc[],
  personId: string,
  db: ReturnType<typeof getDb>,
) {
  const {
    loadPastoralEnrichmentTwigga,
  } = await import('./feed-twigga');

  const contentIds = pastoralDocs.map((d) => d.id);
  const mediaRows = pastoralDocs.flatMap((d) => mediaRowsFromDoc(d));
  const audienceRows = pastoralDocs.flatMap((d) => audienceRowsFromDoc(d));
  const translationRows = pastoralDocs.flatMap((d) =>
    translationRowsFromDoc(d),
  );
  const tagRows = pastoralDocs.flatMap((d) =>
    ministryTagRowsFromDoc(d).map((r) => ({
      contentId: r.contentId,
      unitId: r.organisationalUnitId,
    })),
  );

  const [docs, assets] = await Promise.all([
    loadPastoralEnrichmentTwigga(
      ctx,
      contentIds,
      personId,
      pastoralDocs,
      tagRows.map((t) => t.unitId).filter((id): id is string => Boolean(id)),
    ),
    loadMediaAssetsById(db, ctx, collectAssetIds(mediaRows)),
  ]);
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

  const unitNameById = new Map(docs.unitRows.map((u) => [u.id, u.name]));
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
      docs.reactionRows.map((r) => [r.contentId, Number(r.total)]),
    ),
    commentTotals: new Map(
      docs.commentRows.map((r) => [r.contentId, Number(r.total)]),
    ),
    myReactions: new Map(
      docs.mineRows.map((r) => [r.contentId, r.reactionCode]),
    ),
    savedIds: new Set(docs.bookmarkRows.map((r) => r.contentId)),
    translationsByContent,
    unitNameById,
    eventById: new Map(docs.eventRows.map((e) => [e.id, e])),
    venueById: new Map(docs.venueRows.map((v) => [v.id, v])),
    ministryTagsByContent,
    churchName: docs.churchName,
    churchLogoUrl: docs.churchLogoUrl,
  };
}

/**
 * Source-of-truth merge used to write `member_feed` cards and as GET fallback.
 * Combines pastoral, announcement, and member_post rows.
 */
export async function assembleMemberFeedCandidates(
  ctx: Ctx,
): Promise<MemberFeedItem[]> {
  if (!ctx.churchId) throw notFound();
  const personId = ctx.actor.personId;
  if (!personId) return [];

  const db = getDb();
  void ensureChurchQueryIndexes(ctx.churchId);

  const candidates: MemberFeedItem[] = [];
  const [pastoralDocs, listedAnnouncements, memberPostBundle] =
    await Promise.all([
      listPublishedPastoralDocsVisibleToMember(db, ctx, personId, {
        showInHome: true,
        limit: 50,
      }).catch(() => [] as PastoralContentDoc[]),
      listAnnouncements(ctx).catch(() => ({ data: [] as Awaited<
        ReturnType<typeof listAnnouncements>
      >['data'] })),
      (async () => {
        try {
          const settings = await readMemberPostsSettings(ctx);
          if (!settings.enabled) return { rows: [] as Awaited<
            ReturnType<typeof listPublishedMemberPostsForFeed>
          >, nameById: new Map<string, string>() };
          const rows = await listPublishedMemberPostsForFeed(ctx, 40);
          const personIds = [...new Set(rows.map((r) => r.post.personId))];
          let nameById = new Map<string, string>();
          if (personIds.length > 0) {
            const { loadPersonDisplayNamesTwigga } = await import('./feed-twigga');
            nameById = await loadPersonDisplayNamesTwigga(ctx, personIds);
          }
          return { rows, nameById };
        } catch {
          return {
            rows: [] as Awaited<
              ReturnType<typeof listPublishedMemberPostsForFeed>
            >,
            nameById: new Map<string, string>(),
          };
        }
      })(),
    ]);

  const enrichment = await loadPastoralEnrichment(
    ctx,
    pastoralDocs,
    personId,
  );

  const locale = ctx.locale ?? 'en';

  for (const doc of pastoralDocs) {
    const row = contentRowFromDoc(doc);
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

  for (const a of listedAnnouncements.data) {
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

  for (const packed of memberPostBundle.rows) {
    const row = packed.post;
    const postMedia = packed.media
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
          },
        };
      });
    candidates.push(
      mapMemberPostToUnifiedPost({
        id: row.id,
        body: row.body,
        publishedAt: row.publishedAt,
        editedAt: row.editedAt,
        displayName: memberPostBundle.nameById.get(row.personId) ?? null,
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

  candidates.sort((a, b) => {
    const byTime = b.publishedAt.localeCompare(a.publishedAt);
    if (byTime !== 0) return byTime;
    const bySource = a.source.localeCompare(b.source);
    if (bySource !== 0) return bySource;
    return b.sourceId.localeCompare(a.sourceId);
  });
  return candidates;
}

/**
 * Aggregated member feed as unified Posts.
 * Prefers write-time `member_feed` cards; falls back to a source merge.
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
  void ensureChurchQueryIndexes(ctx.churchId);

  const promoteP = promoteDueScheduledPastoral(db, ctx).then((promoted) => {
    if (promoted.length === 0) return;
    void import('@/modules/pastoral/notices').then(({ recordPublicationNotice }) => {
      for (const row of promoted) {
        void recordPublicationNotice(ctx, row).catch(() => undefined);
      }
    });
    void import('./feed-cards').then(({ syncMemberFeedCard }) => {
      for (const row of promoted) {
        void syncMemberFeedCard(ctx, 'pastoral', row.id).catch(() => undefined);
      }
    });
  });
  void promoteP.catch(() => undefined);

  const { listMemberFeedCards, upsertMemberFeedCard } = await import(
    './feed-cards'
  );
  let candidates = await listMemberFeedCards(ctx, limit).catch(() => []);
  if (candidates.length === 0) {
    candidates = await assembleMemberFeedCandidates(ctx);
    void Promise.all(
      candidates.map((item) => upsertMemberFeedCard(ctx, item)),
    ).catch(() => undefined);
  }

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
