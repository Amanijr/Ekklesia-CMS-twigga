'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  TabList,
  Tab,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { SpiritualGrowthTileView } from '@/app/_ekklesia/member-surfaces';

type CategoryId =
  | 'for_you'
  | 'devotionals'
  | 'bible_verses'
  | 'sermons'
  | 'pastoral_messages'
  | 'programmes'
  | 'my_library';

interface SpiritualGrowthItem {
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

interface HubResponse {
  category: CategoryId;
  query: string | null;
  highlight: SpiritualGrowthItem | null;
  categories: Array<{ id: CategoryId; count: number | null }>;
  items: SpiritualGrowthItem[];
  library?: {
    bookmarks: SpiritualGrowthItem[];
    continueListening: SpiritualGrowthItem[];
    completed: SpiritualGrowthItem[];
  };
}

const CATEGORIES: CategoryId[] = [
  'for_you',
  'devotionals',
  'bible_verses',
  'sermons',
  'pastoral_messages',
  'programmes',
  'my_library',
];

/**
 * Spiritual Growth hub — organized discovery (categories + search).
 * Visual language follows member sheet: chips, list rows, gold accents.
 */
export function SpiritualGrowthClient(): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const [category, setCategory] = useState<CategoryId>('for_you');
  const [q, setQ] = useState('');
  const [submittedQ, setSubmittedQ] = useState('');
  const [data, setData] = useState<HubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        category,
        limit: '40',
      });
      if (submittedQ.trim()) params.set('q', submittedQ.trim());
      const res = await apiFetch<HubResponse>(
        `/api/v1/member/spiritual-growth?${params.toString()}`,
      );
      setData(res);
    } catch (e) {
      setData(null);
      setError(e instanceof ApiError ? e.message : t('hubLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [category, submittedQ, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = new Map(
    (data?.categories ?? []).map((c) => [c.id, c.count] as const),
  );

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 pb-8">
      <header className="flex flex-col gap-2 pt-1">
        <h1 className="font-[family-name:var(--font-scripture)] text-[1.65rem] font-medium leading-snug tracking-tight text-foreground">
          {t('hubTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('hubLede')}</p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSubmittedQ(q);
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
            aria-label={t('searchPlaceholder')}
          />
        </div>
        <Button type="submit" variant="secondary" size="sm">
          {t('search')}
        </Button>
      </form>

      <Tabs
        value={category}
        onValueChange={(v) => setCategory(v as CategoryId)}
      >
        <TabList
          aria-label={t('categoriesAria')}
          className="flex gap-1 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {CATEGORIES.map((id) => {
            const count = counts.get(id);
            const label =
              count != null && id !== 'my_library'
                ? `${categoryLabel(t, id)} (${count})`
                : categoryLabel(t, id);
            return (
              <Tab key={id} value={id} className="shrink-0 whitespace-nowrap">
                {label}
              </Tab>
            );
          })}
        </TabList>
      </Tabs>

      {error && !data ? (
        <EmptyState
          icon="book"
          tone="peach"
          title={t('hubLoadFailed')}
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              {t('tryAgain')}
            </Button>
          }
        />
      ) : null}

      {loading && !data ? <HubSkeleton /> : null}

      {data && category === 'for_you' && !submittedQ && data.highlight ? (
        <HighlightCard item={data.highlight} />
      ) : null}

      {data && category === 'my_library' ? (
        <LibrarySections library={data.library} />
      ) : null}

      {data && category !== 'my_library' ? (
        <section className="flex flex-col gap-3" aria-label={t('resultsAria')}>
          {loading ? null : data.items.length === 0 ? (
            <EmptyState
              icon="book"
              tone="gold"
              title={
                category === 'programmes'
                  ? t('programmesEmptyTitle')
                  : submittedQ
                    ? t('searchEmpty')
                    : t('categoryEmpty')
              }
              description={
                category === 'programmes'
                  ? t('programmesEmptyBody')
                  : undefined
              }
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {data.items.map((item) => (
                <li key={item.id}>
                  <ResourceRow item={item} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function LibrarySections({
  library,
}: {
  library:
    | {
        bookmarks: SpiritualGrowthItem[];
        continueListening: SpiritualGrowthItem[];
        completed: SpiritualGrowthItem[];
      }
    | undefined;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const empty =
    !library ||
    (library.bookmarks.length === 0 &&
      library.continueListening.length === 0 &&
      library.completed.length === 0);

  if (empty) {
    return (
      <EmptyState
        icon="bookmark"
        tone="gold"
        title={t('libraryEmptyTitle')}
        description={t('libraryEmptyBody')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {library!.continueListening.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">
            {t('continueListening')}
          </h2>
          <ul className="flex flex-col gap-2">
            {library!.continueListening.map((item) => (
              <li key={`c-${item.id}`}>
                <ResourceRow item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {library!.bookmarks.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">
            {t('bookmarks')}
          </h2>
          <ul className="flex flex-col gap-2">
            {library!.bookmarks.map((item) => (
              <li key={`b-${item.id}`}>
                <ResourceRow item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {library!.completed.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">
            {t('completedSection')}
          </h2>
          <ul className="flex flex-col gap-2">
            {library!.completed.map((item) => (
              <li key={`d-${item.id}`}>
                <ResourceRow item={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function categoryLabel(
  t: ReturnType<typeof useTranslations<'SpiritualGrowth'>>,
  id: CategoryId,
): string {
  switch (id) {
    case 'for_you':
      return t('catForYou');
    case 'devotionals':
      return t('catDevotionals');
    case 'bible_verses':
      return t('catBibleVerses');
    case 'sermons':
      return t('catSermons');
    case 'pastoral_messages':
      return t('catPastoralMessages');
    case 'programmes':
      return t('catProgrammes');
    case 'my_library':
      return t('catMyLibrary');
    default:
      return id;
  }
}

function HighlightCard({
  item,
}: {
  item: SpiritualGrowthItem;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  return (
    <Link
      href={item.href}
      className="block overflow-hidden rounded-2xl bg-surface focus-ring"
    >
      <div className="relative aspect-[16/9] w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.coverUrl || '/brand/imagery/worship-cross.jpg'}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-end p-5 text-white">
          <p className="text-[0.65rem] font-medium uppercase tracking-wide text-[color:var(--brand-gold)]">
            {t('dailyHighlight')}
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-scripture)] text-xl font-medium leading-snug">
            {item.title}
          </h2>
          {(item.verseText || item.bodyPreview) && (
            <p className="mt-2 line-clamp-2 text-sm text-white/85">
              {item.verseText || item.bodyPreview}
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}

function ResourceRow({
  item,
}: {
  item: SpiritualGrowthItem;
}): React.ReactElement {
  return <SpiritualGrowthTileView item={item} interactive />;
}

function HubSkeleton(): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton size="block" className="aspect-[16/9] w-full rounded-2xl" />
      <Skeleton size="block" className="h-20 w-full rounded-2xl" />
      <Skeleton size="block" className="h-20 w-full rounded-2xl" />
    </div>
  );
}
