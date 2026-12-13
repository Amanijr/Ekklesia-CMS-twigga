import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import { listMemberLibrary } from '@/modules/pastoral/member-library';
import {
  listPublishedPastoralForMember,
  promoteDueScheduledPastoral,
} from '@/modules/pastoral/repository';

export const SPIRITUAL_GROWTH_CATEGORIES = [
  'for_you',
  'devotionals',
  'bible_verses',
  'sermons',
  'pastoral_messages',
  'programmes',
  'my_library',
] as const;
export type SpiritualGrowthCategory =
  (typeof SPIRITUAL_GROWTH_CATEGORIES)[number];

const CATEGORY_TYPES: Record<
  Exclude<SpiritualGrowthCategory, 'for_you' | 'my_library' | 'programmes'>,
  readonly string[]
> = {
  devotionals: ['devotional', 'bible_study', 'prayer_resource'],
  bible_verses: ['bible_verse'],
  sermons: ['sermon'],
  pastoral_messages: ['pastoral_message', 'ministry_publication'],
};

export interface SpiritualGrowthItem {
  id: string;
  contentType: string;
  title: string;
  summary: string | null;
  bodyPreview: string | null;
  verseText: string | null;
  bibleTranslation: string | null;
  speakerName: string | null;
  authorLabel: string | null;
  publishedAt: string | null;
  coverUrl: string | null;
  href: string;
}

export interface SpiritualGrowthHub {
  category: SpiritualGrowthCategory;
  query: string | null;
  highlight: SpiritualGrowthItem | null;
  categories: Array<{
    id: SpiritualGrowthCategory;
    count: number | null;
  }>;
  items: SpiritualGrowthItem[];
  library?: {
    bookmarks: SpiritualGrowthItem[];
    continueListening: SpiritualGrowthItem[];
    completed: SpiritualGrowthItem[];
  };
}

function preview(value: string | null | undefined, max = 160): string | null {
  if (!value) return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function coverUrl(mediaId: string | null | undefined): string | null {
  return mediaId ? `/api/v1/media/${mediaId}/content` : null;
}

function toItem(
  row: Awaited<ReturnType<typeof listPublishedPastoralForMember>>[number],
): SpiritualGrowthItem {
  return {
    id: row.id,
    contentType: row.contentType,
    title: row.title,
    summary: row.summary,
    bodyPreview: preview(row.verseText ?? row.body),
    verseText: row.verseText,
    bibleTranslation: row.bibleTranslation,
    speakerName: row.speakerName,
    authorLabel: row.authorLabel,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    coverUrl: coverUrl(row.coverMediaId),
    href: `/spiritual-growth/${row.id}`,
  };
}

function matchesQuery(
  item: SpiritualGrowthItem,
  q: string,
): boolean {
  const hay = [
    item.title,
    item.summary,
    item.bodyPreview,
    item.verseText,
    item.speakerName,
    item.authorLabel,
    item.contentType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

function inCategory(
  contentType: string,
  category: SpiritualGrowthCategory,
): boolean {
  if (category === 'for_you' || category === 'my_library') return true;
  if (category === 'programmes') {
    return contentType === 'devotional_programme';
  }
  const types = CATEGORY_TYPES[category];
  return types.includes(contentType);
}

/**
 * Spiritual Growth hub: categories, optional search, published pastoral only.
 */
export async function getSpiritualGrowthHub(
  ctx: Ctx,
  query: {
    category?: string;
    q?: string;
    limit?: number;
  } = {},
): Promise<SpiritualGrowthHub> {
  if (!ctx.churchId) throw notFound();
  const personId = ctx.actor.personId;
  if (!personId) {
    return emptyHub('for_you');
  }

  const category = (
    SPIRITUAL_GROWTH_CATEGORIES as readonly string[]
  ).includes(query.category ?? '')
    ? (query.category as SpiritualGrowthCategory)
    : 'for_you';
  const q = query.q?.trim().toLowerCase() || null;
  const limit = Math.min(Math.max(query.limit ?? 30, 1), 50);

  if (category === 'programmes') {
    const { listProgrammeHubItems } = await import(
      '@/modules/pastoral/programmes'
    );
    let items = (await listProgrammeHubItems(ctx)).map((row) => ({
      id: row.id,
      contentType: row.contentType,
      title: row.title,
      summary: row.summary,
      bodyPreview: preview(row.summary),
      verseText: null,
      bibleTranslation: null,
      speakerName: null,
      authorLabel: row.authorLabel,
      publishedAt: row.publishedAt,
      coverUrl: row.coverUrl,
      href: row.href,
    }));
    if (q) items = items.filter((item) => matchesQuery(item, q));
    items = items.slice(0, limit);
    return {
      category,
      query: q,
      highlight: null,
      categories: categoryCounts(items).map((c) =>
        c.id === 'programmes' ? { id: c.id, count: items.length } : c,
      ),
      items,
    };
  }

  if (category === 'my_library') {
    const library = await listMemberLibrary(ctx);
    const toItem = (row: {
      id: string;
      contentType: string;
      title: string;
      summary: string | null;
      href: string;
      coverUrl: string | null;
    }): SpiritualGrowthItem => ({
      id: row.id,
      contentType: row.contentType,
      title: row.title,
      summary: row.summary,
      bodyPreview: row.summary,
      verseText: null,
      bibleTranslation: null,
      speakerName: null,
      authorLabel: null,
      publishedAt: null,
      coverUrl: row.coverUrl,
      href: row.href,
    });
    const bookmarkItems = library.bookmarks.map(toItem);
    return {
      category,
      query: q,
      highlight: null,
      categories: categoryCounts(null).map((c) =>
        c.id === 'my_library'
          ? {
              id: c.id,
              count:
                library.bookmarks.length +
                library.continueListening.length +
                library.completed.length,
            }
          : c,
      ),
      items: bookmarkItems,
      library: {
        bookmarks: bookmarkItems,
        continueListening: library.continueListening.map(toItem),
        completed: library.completed.map(toItem),
      },
    };
  }

  const db = getDb();
  const promoteP = promoteDueScheduledPastoral(db, ctx).then((promoted) => {
    if (promoted.length === 0) return;
    void import('@/modules/pastoral/notices').then(({ recordPublicationNotice }) => {
      for (const row of promoted) {
        void recordPublicationNotice(ctx, row).catch(() => undefined);
      }
    });
  });
  const rows = await listPublishedPastoralForMember(db, ctx, personId, {
    showInSpiritualGrowth: true,
    limit: 100,
  });
  void promoteP.catch(() => undefined);

  let items = rows.map(toItem).filter((item) => inCategory(item.contentType, category));
  if (q) items = items.filter((item) => matchesQuery(item, q));
  items = items.slice(0, limit);

  const allForCounts = rows.map(toItem);
  const highlight =
    allForCounts.find((i) => i.contentType === 'bible_verse') ??
    allForCounts[0] ??
    null;

  return {
    category,
    query: q,
    highlight: category === 'for_you' && !q ? highlight : null,
    categories: categoryCounts(allForCounts),
    items,
  };
}

function categoryCounts(
  items: SpiritualGrowthItem[] | null,
): SpiritualGrowthHub['categories'] {
  return SPIRITUAL_GROWTH_CATEGORIES.map((id) => {
    if (id === 'my_library') return { id, count: null };
    if (!items) return { id, count: 0 };
    if (id === 'for_you') return { id, count: items.length };
    return {
      id,
      count: items.filter((i) => inCategory(i.contentType, id)).length,
    };
  });
}

function emptyHub(category: SpiritualGrowthCategory): SpiritualGrowthHub {
  return {
    category,
    query: null,
    highlight: null,
    categories: categoryCounts([]),
    items: [],
  };
}
