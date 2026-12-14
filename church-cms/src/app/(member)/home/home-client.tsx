'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ApiError,
  apiFetch,
  useSession,
  readSnapshot,
  writeSnapshot,
  SNAPSHOT_KEYS,
} from '@/app/_ekklesia/session';
import {
  Avatar,
  Button,
  EmptyState,
  Skeleton,
  Spinner,
  useIsClient,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import {
  firstName,
  formatEventTime,
  formatServiceDate,
  timeOfDayGreeting,
} from '../_shared/formatters';
import type {
  MemberFeedItem,
  MemberHomeDashboard,
} from '../_shared/api-types';
import { FeedPostViewer, PostCard } from '../_shared/post-card';

/** How many announcement posts to preview on Home before “See more”. */
const HOME_ANNOUNCEMENT_PREVIEW = 1;
/** Page size for infinite-scroll pages after the Home bootstrap feed. */
const FEED_PAGE_SIZE = 6;

/**
 * Member Home — greeting → featured → shortcuts → immediate announcement → social feed.
 * Full announcements on /announcements; member compose stays deferred.
 */
export function HomeClient(): React.ReactElement {
  const t = useTranslations('Home');
  const { user, loading: sessionLoading } = useSession();
  const isClient = useIsClient();
  const [data, setData] = useState<MemberHomeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedPage, setFeedPage] = useState<{
    items: MemberFeedItem[];
    nextCursor: string | null;
  }>({ items: [], nextCursor: null });
  const [feedLoading, setFeedLoading] = useState(true);

  useLayoutEffect(() => {
    const home = readSnapshot<MemberHomeDashboard>(SNAPSHOT_KEYS.memberHome);
    const feed = readSnapshot<{
      items: MemberFeedItem[];
      nextCursor: string | null;
    }>(SNAPSHOT_KEYS.memberFeed);
    if (home) {
      setData(home);
      setLoading(false);
    }
    if (feed?.items?.length) {
      setFeedPage(feed);
      setFeedLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<MemberHomeDashboard>('/api/v1/member/home');
      setData(res);
      writeSnapshot(SNAPSHOT_KEYS.memberHome, res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('somethingWrong'));
      setData((prev) => prev);
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadFeed = useCallback(async () => {
    try {
      const page = await apiFetch<{
        items: MemberFeedItem[];
        nextCursor: string | null;
      }>(`/api/v1/member/feed?limit=${FEED_PAGE_SIZE}`);
      const next = {
        items: page.items ?? [],
        nextCursor: page.nextCursor ?? null,
      };
      setFeedPage(next);
      writeSnapshot(SNAPSHOT_KEYS.memberFeed, next);
    } catch {
      setFeedPage((prev) => prev);
    } finally {
      setFeedLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const displayName =
    data?.member?.displayName ?? user?.displayName ?? t('friend');
  const givenName = data?.member?.firstName ?? firstName(displayName, t('friend'));
  const greetingKey = isClient
    ? greetingMessageKey(timeOfDayGreeting())
    : 'greetingMorning';
  const greeting = `${t(greetingKey)}, ${givenName}`;

  if (loading && !data && !user) {
    return <HomeSkeleton />;
  }

  if (error && !data) {
    return (
      <EmptyState
        icon="home"
        tone="peach"
        title={t('loadFailTitle')}
        description={error}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            {t('tryAgain')}
          </Button>
        }
      />
    );
  }

  const waitingHome = loading && !data;
  const membershipStatus = data?.membership?.status;
  const restricted =
    !waitingHome &&
    (membershipStatus === 'inactive' ||
      (membershipStatus == null && !data?.member));

  return (
    <div className="member-home relative flex w-full flex-col gap-4 pb-5 min-[360px]:gap-5 min-[360px]:pb-6 sm:gap-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-3 -top-4 h-44 bg-[radial-gradient(120%_80%_at_50%_-10%,color-mix(in_srgb,var(--brand-gold-tint)_88%,transparent),transparent_70%)] min-[360px]:-inset-x-4 min-[360px]:h-56 sm:-inset-x-6"
      />

      <header className="member-home-enter relative flex items-start gap-3 pt-0.5 min-[360px]:gap-3.5 [animation-delay:0ms]">
        <Link
          href="/profile"
          aria-label={t('openProfile')}
          className="mt-0.5 shrink-0 rounded-full focus-ring"
        >
          <Avatar
            name={displayName}
            src={data?.member?.photoUrl ?? undefined}
            size="md"
            tone="brand"
            ring
            className="ring-[color:var(--brand-gold-soft)] min-[360px]:h-12 min-[360px]:w-12 min-[360px]:text-base"
          />
        </Link>
        <div className="min-w-0 flex-1 space-y-1 min-[360px]:space-y-2">
          <h1 className="font-[family-name:var(--font-scripture)] text-[1.35rem] font-medium leading-[1.2] tracking-tight text-foreground min-[360px]:text-[1.65rem] sm:text-[1.9rem]">
            {sessionLoading ? t('welcome') : greeting}
          </h1>
          <p className="max-w-[22rem] text-xs leading-relaxed text-muted-foreground min-[360px]:text-[0.9375rem]">
            {t('blessing')}
          </p>
        </div>
      </header>

      {restricted ? (
        <EmptyState
          icon="building"
          tone="peach"
          title={t('membershipRestrictedTitle')}
          description={t('membershipRestrictedBody')}
          action={
            <Link href="/church">
              <Button variant="secondary" size="sm">
                {t('shortcutMyChurch')}
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="member-home-enter relative [animation-delay:60ms]">
            <FeaturedServiceCard
              service={data?.nextService ?? null}
              church={data?.church ?? null}
              loading={loading}
            />
          </div>
          <div className="member-home-enter relative [animation-delay:120ms]">
            <QuickActions shortcuts={data?.shortcuts} />
          </div>
          <div className="member-home-enter relative mt-1 [animation-delay:180ms]">
            <ImmediateAnnouncementsSection
              items={feedPage.items}
              loading={feedLoading}
            />
          </div>
          <div className="member-home-enter relative [animation-delay:220ms]">
            <SocialFeedSection
              initialItems={feedPage.items}
              initialCursor={feedPage.nextCursor}
              loading={feedLoading}
            />
          </div>
        </>
      )}
    </div>
  );
}

function greetingMessageKey(
  phrase: string,
):
  | 'greetingBlessings'
  | 'greetingMorning'
  | 'greetingAfternoon'
  | 'greetingEvening' {
  if (phrase === 'Good morning') return 'greetingMorning';
  if (phrase === 'Good afternoon') return 'greetingAfternoon';
  if (phrase === 'Good evening') return 'greetingEvening';
  return 'greetingBlessings';
}

function FeaturedServiceCard({
  service,
  church,
  loading,
}: {
  service: MemberHomeDashboard['nextService'];
  church: MemberHomeDashboard['church'];
  loading: boolean;
}): React.ReactElement {
  const t = useTranslations('Home');
  const churchName =
    church?.displayName?.trim() ||
    church?.shortName?.trim() ||
    church?.name?.trim() ||
    null;
  const coverSrc = church?.coverUrl || '/brand/imagery/hero-church.jpg';

  if (loading && !service) {
    return (
      <Skeleton
        size="block"
        className="aspect-[4/3] w-full rounded-2xl min-[360px]:aspect-[5/4] min-[360px]:rounded-[1.25rem] sm:aspect-[16/10]"
      />
    );
  }

  if (!service) {
    return (
      <section
        aria-labelledby="featured-empty-title"
        className="relative overflow-hidden rounded-2xl bg-surface shadow-[0_12px_40px_-18px_rgba(23,23,23,0.35)] ring-1 ring-black/5 min-[360px]:rounded-[1.25rem]"
      >
        <Link
          href="/church"
          className="group relative block rounded-2xl focus-ring min-[360px]:rounded-[1.25rem]"
        >
          <div className="relative aspect-[4/3] w-full min-[360px]:aspect-[5/4] sm:aspect-[16/10]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverSrc}
              alt={churchName ? `${churchName} cover` : ''}
              className="absolute inset-0 h-full w-full object-cover"
              fetchPriority="high"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />
            {church?.logoUrl ? (
              <div className="absolute left-3 top-3 min-[360px]:left-4 min-[360px]:top-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={church.logoUrl}
                  alt=""
                  className="size-9 rounded-full object-cover shadow-md ring-2 ring-white/90 min-[360px]:size-12"
                  loading="lazy"
                />
              </div>
            ) : null}
            <div className="absolute inset-0 flex flex-col justify-end p-4 min-[360px]:p-5 sm:p-6">
              <h2
                id="featured-empty-title"
                className="font-[family-name:var(--font-scripture)] text-[1.25rem] font-medium leading-snug text-white min-[360px]:text-[1.5rem] sm:text-[1.75rem]"
              >
                {churchName ?? t('nothingFeatured')}
              </h2>
              <p className="mt-1.5 line-clamp-2 max-w-[28rem] text-xs leading-relaxed text-white/85 min-[360px]:mt-2 min-[360px]:text-sm">
                {church?.motto?.trim() || t('welcomeChurchBody')}
              </p>
              <span className="mt-3 inline-flex h-9 items-center justify-center self-start rounded-md bg-brand-gold px-3.5 text-sm font-medium text-foreground shadow-sm transition-colors group-hover:bg-brand-gold-strong min-[360px]:mt-5 min-[360px]:h-10 min-[360px]:px-4">
                {t('shortcutMyChurch')}
              </span>
            </div>
          </div>
        </Link>
      </section>
    );
  }

  const imageSrc =
    service.posterUrl ||
    church?.coverUrl ||
    '/brand/imagery/worship-cross.jpg';
  const time = formatEventTime(service.startsAt);
  const endTime = formatEventTime(service.endsAt);
  const when = [formatServiceDate(service.serviceDate), time]
    .filter(Boolean)
    .join(' · ');
  const schedule =
    time && endTime
      ? `${formatServiceDate(service.serviceDate)} · ${time} – ${endTime}`
      : when;

  return (
    <section aria-labelledby="featured-service-title">
      <Link
        href={`/events/${service.id}`}
        className="group relative block overflow-hidden rounded-2xl shadow-[0_12px_40px_-18px_rgba(23,23,23,0.35)] ring-1 ring-black/5 focus-ring min-[360px]:rounded-[1.25rem]"
      >
        <div className="relative aspect-[4/3] w-full min-[360px]:aspect-[5/4] sm:aspect-[16/10]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageSrc}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            fetchPriority="high"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/10" />
          {church?.logoUrl ? (
            <div className="absolute left-3 top-3 min-[360px]:left-4 min-[360px]:top-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={church.logoUrl}
                alt=""
                className="size-9 rounded-full object-cover shadow-md ring-2 ring-white/90 min-[360px]:size-10"
                loading="lazy"
              />
            </div>
          ) : null}
          <div className="absolute inset-0 flex flex-col justify-end p-4 text-white min-[360px]:p-5 sm:p-6">
            <p className="text-[0.6875rem] font-medium text-white/75 min-[360px]:text-xs">
              {t('upNext')}
            </p>
            <h2
              id="featured-service-title"
              className="mt-1 font-[family-name:var(--font-scripture)] text-[1.25rem] font-medium leading-snug min-[360px]:text-[1.5rem] sm:text-[1.75rem]"
            >
              {service.title}
            </h2>
            <div className="mt-2 flex flex-col gap-1 text-xs text-white/88 min-[360px]:mt-3 min-[360px]:gap-1.5 min-[360px]:text-sm">
              {schedule ? (
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Icon name="calendar" size={16} className="shrink-0" />
                  <span className="truncate">{schedule}</span>
                </span>
              ) : null}
              {service.venueLabel ? (
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Icon name="pin" size={16} className="shrink-0" />
                  <span className="truncate">{service.venueLabel}</span>
                </span>
              ) : null}
            </div>
            <span className="mt-3 inline-flex h-9 items-center justify-center self-start rounded-md bg-brand-gold px-3.5 text-sm font-medium text-foreground shadow-sm transition-colors group-hover:bg-brand-gold-strong min-[360px]:mt-5 min-[360px]:h-10 min-[360px]:px-4">
              {t('viewDetails')}
            </span>
          </div>
        </div>
      </Link>
    </section>
  );
}

function QuickActions({
  shortcuts,
}: {
  shortcuts: MemberHomeDashboard['shortcuts'] | undefined;
}): React.ReactElement {
  const t = useTranslations('Home');
  const items = [
    {
      href: '/church',
      icon: 'building' as const,
      label: t('shortcutMyChurch'),
      enabled: shortcuts?.myChurch !== false,
    },
    {
      href: '/community',
      icon: 'users' as const,
      label: t('shortcutMinistries'),
      enabled: shortcuts?.ministries !== false,
    },
    {
      href: '/events',
      icon: 'calendar' as const,
      label: t('shortcutEvents'),
      enabled: shortcuts?.events !== false,
    },
    {
      href: '/profile',
      icon: 'user' as const,
      label: t('shortcutProfile'),
      enabled: true,
    },
  ];

  return (
    <nav
      aria-label={t('quickActions')}
      className="rounded-2xl border border-border/60 bg-surface px-1.5 py-2.5 shadow-[0_1px_2px_rgba(23,23,23,0.04)] min-[360px]:px-2 min-[360px]:py-3 lg:hidden"
    >
      <ul className="grid grid-cols-4 gap-0.5 min-[360px]:gap-1">
        {items.map((item) => (
          <li key={item.href} className="min-w-0">
            {item.enabled ? (
              <Link
                href={item.href}
                className="flex flex-col items-center gap-1 rounded-xl px-0.5 py-1 text-center transition-colors hover:bg-[color:var(--brand-gold-tint)]/70 focus-ring min-[360px]:gap-1.5"
              >
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-brand-gold text-foreground shadow-sm min-[360px]:size-12 sm:size-[3.25rem]">
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="line-clamp-2 max-w-full px-0.5 text-[0.625rem] font-medium leading-snug text-foreground min-[360px]:text-[0.6875rem] sm:text-xs">
                  {item.label}
                </span>
              </Link>
            ) : (
              <span className="flex flex-col items-center gap-1 px-0.5 py-1 text-center opacity-40 min-[360px]:gap-1.5">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-surface-muted text-muted-foreground min-[360px]:size-12 sm:size-[3.25rem]">
                  <Icon name={item.icon} size={18} />
                </span>
                <span className="line-clamp-2 max-w-full px-0.5 text-[0.625rem] font-medium leading-snug min-[360px]:text-[0.6875rem] sm:text-xs">
                  {item.label}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ImmediateAnnouncementsSection({
  items,
  loading,
}: {
  items: ReadonlyArray<MemberFeedItem>;
  loading: boolean;
}): React.ReactElement {
  const t = useTranslations('Home');
  const announcements = items.filter((item) => item.source === 'announcement');
  const preview = announcements.slice(0, HOME_ANNOUNCEMENT_PREVIEW);
  const hasMore = announcements.length > HOME_ANNOUNCEMENT_PREVIEW;
  const [viewerKey, setViewerKey] = useState<string | null>(null);

  return (
    <section
      aria-labelledby="home-announcements-heading"
      className="flex flex-col gap-3 min-[360px]:gap-4"
    >
      <div className="flex items-end justify-between gap-2 border-b border-border/60 pb-2 min-[360px]:gap-3 min-[360px]:pb-3">
        <h2
          id="home-announcements-heading"
          className="min-w-0 font-[family-name:var(--font-scripture)] text-base font-medium text-foreground min-[360px]:text-lg"
        >
          {t('announcementsTitle')}
        </h2>
        {hasMore || preview.length > 0 ? (
          <Link
            href="/announcements"
            className="shrink-0 pb-0.5 text-xs font-medium text-[color:var(--brand-gold-ink)] hover:underline focus-ring rounded-sm min-[360px]:text-sm"
          >
            {t('announcementsSeeMore')}
          </Link>
        ) : null}
      </div>

      {loading && preview.length === 0 ? (
        <Skeleton size="block" className="h-72 w-full rounded-xl" />
      ) : preview.length === 0 ? (
        <p className="rounded-2xl border border-border/50 bg-surface px-4 py-8 text-center text-sm text-muted-foreground">
          {t('announcementsEmptyBody')}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {preview.map((item, index) => (
            <li key={item.key}>
              <PostCard
                item={item}
                priority={index === 0}
                onOpenPost={() => setViewerKey(item.key)}
              />
            </li>
          ))}
        </ul>
      )}

      {hasMore ? (
        <Link
          href="/announcements"
          className="inline-flex items-center justify-center gap-1 self-center rounded-md px-3 py-2 text-sm font-medium text-[color:var(--brand-gold-ink)] hover:bg-[color:var(--brand-gold-tint)] focus-ring"
        >
          {t('announcementsSeeMore')}
          <Icon name="arrow-right" size={16} />
        </Link>
      ) : null}

      {viewerKey ? (
        <FeedPostViewer
          open
          items={preview}
          startKey={viewerKey}
          onClose={() => setViewerKey(null)}
        />
      ) : null}
    </section>
  );
}

type MemberFeedPage = {
  items: ReadonlyArray<MemberFeedItem>;
  nextCursor: string | null;
};

function SocialFeedSection({
  initialItems,
  initialCursor,
  loading,
}: {
  initialItems: ReadonlyArray<MemberFeedItem>;
  initialCursor: string | null;
  loading: boolean;
}): React.ReactElement | null {
  const t = useTranslations('Home');
  const previewKeys = useMemo(() => {
    const announcements = initialItems.filter(
      (item) => item.source === 'announcement',
    );
    return new Set(
      announcements
        .slice(0, HOME_ANNOUNCEMENT_PREVIEW)
        .map((item) => item.key),
    );
  }, [initialItems]);

  const bootstrapItems = useMemo(
    () => initialItems.filter((item) => !previewKeys.has(item.key)),
    [initialItems, previewKeys],
  );

  const [items, setItems] = useState<MemberFeedItem[]>(() => [...bootstrapItems]);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewerKey, setViewerKey] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    setItems([...bootstrapItems]);
    setCursor(initialCursor);
    setLoadError(null);
  }, [bootstrapItems, initialCursor]);

  const loadMore = useCallback(async () => {
    if (!cursor || inFlightRef.current) return;
    inFlightRef.current = true;
    setLoadingMore(true);
    setLoadError(null);
    try {
      const page = await apiFetch<MemberFeedPage>(
        `/api/v1/member/feed?limit=${FEED_PAGE_SIZE}&cursor=${encodeURIComponent(cursor)}`,
      );
      const incoming = (page.items ?? []).filter(
        (item) => !previewKeys.has(item.key),
      );
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.key));
        const next = incoming.filter((item) => !seen.has(item.key));
        return next.length > 0 ? [...prev, ...next] : prev;
      });
      setCursor(page.nextCursor ?? null);
    } catch (e) {
      setLoadError(
        e instanceof ApiError ? e.message : t('feedLoadMoreFail'),
      );
    } finally {
      inFlightRef.current = false;
      setLoadingMore(false);
    }
  }, [cursor, previewKeys, t]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !cursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMore();
        }
      },
      { root: null, rootMargin: '240px 0px', threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  if (!loading && items.length === 0 && !cursor) return null;

  return (
    <section
      aria-labelledby="home-feed-heading"
      className="flex flex-col gap-3 min-[360px]:gap-4"
    >
      <div className="flex items-end justify-between gap-2 border-b border-border/60 pb-2 min-[360px]:gap-3 min-[360px]:pb-3">
        <h2
          id="home-feed-heading"
          className="min-w-0 font-[family-name:var(--font-scripture)] text-base font-medium text-foreground min-[360px]:text-lg"
        >
          {t('feedTitle')}
        </h2>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex flex-col gap-3">
          <Skeleton size="block" className="h-56 w-full rounded-xl min-[360px]:h-72" />
          <Skeleton size="block" className="h-48 w-full rounded-xl min-[360px]:h-56" />
        </div>
      ) : (
        <ul className="flex flex-col gap-4 min-[360px]:gap-5">
          {items.map((item, index) => (
            <li key={item.key}>
              <PostCard
                item={item}
                priority={index === 0}
                onOpenPost={() => setViewerKey(item.key)}
              />
            </li>
          ))}
        </ul>
      )}

      {cursor ? (
        <div
          ref={sentinelRef}
          className="flex min-h-10 flex-col items-center justify-center gap-2 py-2"
          aria-live="polite"
        >
          {loadingMore ? (
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner size="sm" />
              {t('feedLoadingMore')}
            </span>
          ) : loadError ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-muted-foreground">{loadError}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void loadMore()}
              >
                {t('feedLoadMoreRetry')}
              </Button>
            </div>
          ) : (
            <span className="sr-only">{t('feedLoadingMore')}</span>
          )}
        </div>
      ) : null}

      {viewerKey ? (
        <FeedPostViewer
          open
          items={items}
          startKey={viewerKey}
          onClose={() => setViewerKey(null)}
          onNearEnd={() => {
            if (cursor) void loadMore();
          }}
        />
      ) : null}
    </section>
  );
}

function HomeSkeleton(): React.ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <div className="flex items-start gap-3.5">
        <Skeleton size="block" className="size-12 shrink-0 rounded-full" />
        <div className="space-y-2">
          <Skeleton size="heading" className="w-56" />
          <Skeleton size="line" className="w-48" />
        </div>
      </div>
      <Skeleton
        size="block"
        className="aspect-[5/4] w-full rounded-[1.25rem] sm:aspect-[16/10]"
      />
      <div className="grid grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <Skeleton size="block" className="size-12 rounded-full" />
            <Skeleton size="line" className="w-10" />
          </div>
        ))}
      </div>
    </div>
  );
}
