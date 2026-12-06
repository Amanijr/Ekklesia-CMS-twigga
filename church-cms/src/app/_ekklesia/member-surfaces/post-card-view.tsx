'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import { ReactionButton } from '@/app/(member)/_shared/post-card/reaction-button';
import type { FeedReactionCode } from '@/app/(member)/_shared/post-card/reaction-state';
import { shouldShowEditedLabel } from '@/modules/pastoral/live-edit';
import { ChurchPostAvatar } from './church-post-avatar';
import type { SurfacePost } from './types';

function relativeTime(iso: string): string {
  try {
    const then = new Date(iso).getTime();
    const now = Date.now();
    const sec = Math.round((now - then) / 1000);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    if (Math.abs(sec) < 60) return rtf.format(-sec, 'second');
    const min = Math.round(sec / 60);
    if (Math.abs(min) < 60) return rtf.format(-min, 'minute');
    const hr = Math.round(min / 60);
    if (Math.abs(hr) < 48) return rtf.format(-hr, 'hour');
    const day = Math.round(hr / 24);
    return rtf.format(-day, 'day');
  } catch {
    return iso;
  }
}

function contentTypeLabel(
  t: ReturnType<typeof useTranslations<'Home'>>,
  contentType: string,
): string {
  switch (contentType) {
    case 'bible_verse':
      return t('dailyVerse');
    case 'sermon':
      return t('sermons');
    case 'devotional':
      return t('verse');
    default:
      return t('postChurch');
  }
}

function asReaction(value: string | null | undefined): FeedReactionCode | null {
  if (
    value === 'amen' ||
    value === 'encouraging' ||
    value === 'inspired' ||
    value === 'thankful'
  ) {
    return value;
  }
  return null;
}

/**
 * Presentational Home feed card — Instagram anatomy:
 * header → media → actions → soft count → caption → view-all comments.
 * Live PostCard wires callbacks; composer preview uses interactive=false.
 */
export function PostCardView({
  item,
  interactive = true,
  engagement,
  onReactionChange,
  onToggleSave,
  onOpenComments,
  onShare,
  onOpenPost,
}: {
  item: SurfacePost;
  interactive?: boolean;
  engagement?: {
    reactionTotal: number;
    commentTotal: number;
    myReaction: FeedReactionCode | null;
    saved: boolean;
    showCounts: boolean;
  };
  onReactionChange?: (next: FeedReactionCode | null) => void;
  onShare?: () => void;
  onToggleSave?: () => void;
  onOpenComments?: () => void;
  /** When set, media tap opens the feed viewer instead of navigating away. */
  onOpenPost?: () => void;
}): React.ReactElement {
  const t = useTranslations('Home');
  const router = useRouter();
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const touchStartX = useRef<number | null>(null);
  const didSwipeRef = useRef(false);

  const isAnnouncement = item.source === 'announcement';
  const policy = item.engagementPolicy;
  const eng = engagement ?? {
    reactionTotal: item.engagement?.reactionTotal ?? 0,
    commentTotal: item.engagement?.commentTotal ?? 0,
    myReaction: asReaction(item.engagement?.myReaction),
    saved: Boolean(item.engagement?.saved),
    showCounts:
      item.source === 'member_post'
        ? false
        : item.engagement?.showCounts !== false,
  };

  const images =
    item.media?.filter((m) => m.kind === 'image' || Boolean(m.variants)) ?? [];
  const multiImage = images.length > 1;

  useEffect(() => {
    setCarouselIndex(0);
  }, [item.key]);

  const goPrev = useCallback(() => {
    if (images.length < 2) return;
    setCarouselIndex((i) => (i - 1 + images.length) % images.length);
  }, [images.length]);

  const goNext = useCallback(() => {
    if (images.length < 2) return;
    setCarouselIndex((i) => (i + 1) % images.length);
  }, [images.length]);

  const onTouchStart = (e: ReactTouchEvent) => {
    if (!multiImage) return;
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
    didSwipeRef.current = false;
  };

  const onTouchEnd = (e: ReactTouchEvent) => {
    if (!multiImage || touchStartX.current == null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    didSwipeRef.current = true;
    if (delta < 0) goNext();
    else goPrev();
  };

  const coverMedia =
    images[carouselIndex] ??
    item.media?.find((m) => m.kind === 'image') ??
    item.media?.find((m) => m.posterUrl);
  const cover =
    coverMedia?.variants?.card ||
    coverMedia?.posterUrl ||
    item.coverUrl ||
    coverMedia?.url ||
    null;
  const coverSrcSet = coverMedia?.variants
    ? `${coverMedia.variants.thumb} 320w, ${coverMedia.variants.card} 720w, ${coverMedia.variants.full} 1440w`
    : undefined;
  // Use stored aspect; if unknown, show the full image (no forced crop box).
  const aspectClass =
    coverMedia?.aspect === '1:1'
      ? 'aspect-square'
      : coverMedia?.aspect === '4:5'
        ? 'aspect-[4/5]'
        : coverMedia?.aspect === '16:9'
          ? 'aspect-video'
          : null;
  const objectPosition =
    coverMedia?.focal != null
      ? `${coverMedia.focal.x * 100}% ${coverMedia.focal.y * 100}%`
      : '50% 35%';

  const preview = item.summary || item.bodyPreview;
  const textBg = !cover ? (item.textBackground ?? null) : null;
  const statusText = (preview || item.title || '').trim();
  const author = item.author?.label ?? item.authorLabel;
  const authorDisplay = author || t('postChurch');
  const sourceBadge =
    item.source === 'announcement'
      ? t('postChurch')
      : item.source === 'member_post' || item.sourceLabel === 'Member post'
        ? t('postMember')
        : item.sourceLabel === 'ministry'
          ? t('postMinistry')
          : contentTypeLabel(t, item.contentType);

  const showActions =
    !isAnnouncement &&
    (item.source === 'pastoral' || item.source === 'member_post');
  const showSave = item.source === 'pastoral';
  const canAct = interactive;
  const showSoftCount =
    showActions && eng.showCounts && eng.reactionTotal > 0;
  const showViewAllComments =
    showActions &&
    Boolean(policy?.commentsEnabled) &&
    eng.commentTotal > 0;

  const mediaInner = cover ? (
    <span
      className={[
        'relative block w-full touch-pan-y overflow-hidden bg-surface-muted select-none',
        aspectClass ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        coverMedia?.blurDataUrl && aspectClass
          ? {
              backgroundImage: `url(${coverMedia.blurDataUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: objectPosition,
            }
          : undefined
      }
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cover}
        srcSet={coverSrcSet}
        sizes="(max-width: 640px) 100vw, 720px"
        alt={coverMedia?.altText ?? ''}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={
          aspectClass
            ? 'h-full w-full object-cover'
            : 'h-auto w-full object-contain'
        }
        style={aspectClass ? { objectPosition } : undefined}
      />
      {multiImage ? (
        <>
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[0.65rem] text-white tabular-nums">
            {carouselIndex + 1}/{images.length}
          </span>
          <button
            type="button"
            className="absolute left-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-sm focus-ring"
            aria-label={t('carouselPrev')}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              goPrev();
            }}
          >
            <Icon name="chevron-left" size={20} />
          </button>
          <button
            type="button"
            className="absolute right-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white shadow-sm focus-ring"
            aria-label={t('carouselNext')}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              goNext();
            }}
          >
            <Icon name="chevron-right" size={20} />
          </button>
        </>
      ) : null}
    </span>
  ) : textBg && statusText ? (
    <span
      className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden px-6 text-center"
      style={{ backgroundColor: textBg.color, color: textBg.ink }}
    >
      <span className="line-clamp-8 whitespace-pre-wrap text-lg font-medium leading-snug">
        {statusText}
      </span>
    </span>
  ) : null;

  const captionText = (
    <>
      {!textBg && (item.title || preview) ? (
        <p className="line-clamp-3 text-sm text-foreground">
          <span className="font-semibold">{authorDisplay}</span>
          {item.title ? (
            <>
              {' '}
              <span className="font-medium">{item.title}</span>
            </>
          ) : null}
          {preview ? (
            <>
              {' '}
              <span className="text-foreground/90">{preview}</span>
            </>
          ) : null}
          {(item.title?.length ?? 0) + (preview?.length ?? 0) > 90 ? (
            <>
              {' '}
              <span className="text-muted-foreground">{t('more')}</span>
            </>
          ) : null}
        </p>
      ) : null}
      {item.links?.venue?.name ? (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {item.links.venue.name}
          {item.links.venue.addressLine
            ? ` · ${item.links.venue.addressLine}`
            : ''}
        </p>
      ) : null}
      {item.links?.event ? (
        <p className="mt-1 text-xs font-medium text-[color:var(--brand-gold-ink)]">
          {t('viewEvent')}
        </p>
      ) : null}
    </>
  );

  return (
    <article className="overflow-hidden rounded-xl border border-border/40 bg-surface shadow-sm">
      {/* 1. Header — avatar · name · time · ⋯ */}
      <header className="flex items-center gap-3 px-3 py-2.5">
        <ChurchPostAvatar author={item.author} fallbackLabel={authorDisplay} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {authorDisplay}
            <span className="mx-1.5 font-normal text-muted-foreground">·</span>
            <span className="font-normal text-muted-foreground">
              {relativeTime(item.publishedAt)}
            </span>
            {shouldShowEditedLabel(item.editedAt, item.publishedAt) ? (
              <>
                <span className="mx-1 font-normal text-muted-foreground">·</span>
                <span
                  className="font-normal text-[color:var(--brand-gold-ink)]"
                  title={new Date(item.editedAt!).toLocaleString()}
                >
                  {t('edited')}
                </span>
              </>
            ) : null}
          </p>
          <p className="truncate text-xs text-muted-foreground">{sourceBadge}</p>
        </div>
        {interactive ? (
          <div className="relative">
            <button
              type="button"
              className="rounded-sm p-1.5 text-muted-foreground hover:text-foreground focus-ring"
              aria-label={t('postMenu')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <Icon name="more-horizontal" size={20} />
            </button>
            {menuOpen ? (
              <div
                id={menuId}
                role="menu"
                className="absolute right-0 z-20 mt-1 min-w-[10rem] rounded-xl border border-border bg-surface py-1 shadow-md"
              >
                {onOpenPost ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2 text-left text-sm text-foreground hover:bg-surface-muted focus-ring"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenPost();
                    }}
                  >
                    {t('openPost')}
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    role="menuitem"
                    className="block px-3 py-2 text-sm text-foreground hover:bg-surface-muted focus-ring"
                    onClick={() => setMenuOpen(false)}
                  >
                    {t('openPost')}
                  </Link>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* 2. Media — full-bleed (image or WhatsApp-style text background) */}
      {mediaInner ? (
        interactive ? (
          <div
            className="block cursor-pointer focus-ring"
            role="button"
            tabIndex={0}
            aria-label={t('openPost')}
            onClick={() => {
              if (didSwipeRef.current) {
                didSwipeRef.current = false;
                return;
              }
              if (onOpenPost) onOpenPost();
              else router.push(item.href);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (onOpenPost) onOpenPost();
                else router.push(item.href);
              }
              if (multiImage && e.key === 'ArrowRight') {
                e.preventDefault();
                goNext();
              }
              if (multiImage && e.key === 'ArrowLeft') {
                e.preventDefault();
                goPrev();
              }
            }}
          >
            {mediaInner}
          </div>
        ) : (
          <div className="block">{mediaInner}</div>
        )
      ) : null}

      {multiImage ? (
        <div className="flex justify-center gap-1.5 py-2">
          {images.map((m, i) => (
            <button
              key={m.id}
              type="button"
              aria-label={t('carouselDot', { n: i + 1 })}
              aria-current={i === carouselIndex ? 'true' : undefined}
              className={[
                'h-1.5 w-1.5 rounded-full focus-ring',
                i === carouselIndex
                  ? 'bg-[color:var(--brand-gold)]'
                  : 'bg-border',
              ].join(' ')}
              onClick={() => setCarouselIndex(i)}
            />
          ))}
        </div>
      ) : null}

      {/* 3. Action row — Amen · Discuss · Share · Save */}
      {showActions ? (
        <div className="flex items-center px-2 pt-2">
          <div className="flex items-center gap-3">
            {policy?.reactionsEnabled ? (
              <ReactionButton
                myReaction={eng.myReaction}
                reactionTotal={eng.reactionTotal}
                showCounts={false}
                disabled={!canAct}
                onChange={(next) => {
                  if (canAct) onReactionChange?.(next);
                }}
              />
            ) : null}
            {policy?.commentsEnabled ? (
              <button
                type="button"
                disabled={!canAct}
                className="inline-flex items-center gap-1.5 rounded-sm p-1.5 text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring disabled:opacity-60"
                aria-label={t('discuss')}
                onClick={() => canAct && onOpenComments?.()}
              >
                <Icon name="chat" size={22} />
              </button>
            ) : null}
            {policy?.shareEnabled ? (
              <button
                type="button"
                disabled={!canAct}
                className="inline-flex items-center gap-1.5 rounded-sm p-1.5 text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring disabled:opacity-60"
                aria-label={t('share')}
                onClick={() => canAct && onShare?.()}
              >
                <Icon name="share" size={22} />
              </button>
            ) : null}
          </div>
          <span className="flex-1" />
          {showSave ? (
            <button
              type="button"
              disabled={!canAct}
              className={[
                'inline-flex items-center rounded-sm p-1.5 focus-ring disabled:opacity-60',
                eng.saved
                  ? 'text-[color:var(--brand-gold-ink)]'
                  : 'text-muted-foreground hover:text-[color:var(--brand-gold-ink)]',
              ].join(' ')}
              aria-label={eng.saved ? t('saved') : t('save')}
              aria-pressed={eng.saved}
              onClick={() => canAct && onToggleSave?.()}
            >
              <Icon name="bookmark" size={22} />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* 4. Soft count (official only) */}
      {showSoftCount ? (
        <p className="px-3 pt-1 text-sm font-semibold text-foreground">
          {t('responsesCount', { count: eng.reactionTotal })}
        </p>
      ) : null}

      {/* 5–6. Caption + view-all comments */}
      <div className="px-3 pb-3 pt-1">
        {interactive && !textBg && (item.title || preview) ? (
          onOpenPost ? (
            <button
              type="button"
              className="block w-full cursor-pointer text-left focus-ring"
              onClick={onOpenPost}
            >
              {captionText}
            </button>
          ) : (
            <Link href={item.href} className="block focus-ring">
              {captionText}
            </Link>
          )
        ) : (
          captionText
        )}
        {showViewAllComments ? (
          <button
            type="button"
            disabled={!canAct}
            className="mt-1.5 block text-sm text-muted-foreground focus-ring disabled:opacity-60"
            onClick={() => canAct && onOpenComments?.()}
          >
            {t('viewAllComments', { count: eng.commentTotal })}
          </button>
        ) : null}
      </div>
    </article>
  );
}
