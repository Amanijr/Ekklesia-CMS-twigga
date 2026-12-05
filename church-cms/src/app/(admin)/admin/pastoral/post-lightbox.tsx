'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { ChurchPostAvatar } from '@/app/_ekklesia/member-surfaces/church-post-avatar';
import { Button, Menu, MenuItem, MenuSeparator } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';

export type LightboxMedia = {
  id: string;
  url: string;
  altText?: string | null;
};

export type PostLightboxPost = {
  id: string;
  title: string;
  status: string;
  contentType: string;
  authorLabel: string | null;
  summary?: string | null;
  body?: string | null;
  publishedAt?: string | null;
  updatedAt: string;
  media: LightboxMedia[];
};

type Props = {
  post: PostLightboxPost;
  onClose: () => void;
  onEdit: () => void;
  onPreview: () => void;
  onDelete?: () => void;
  onSchedule?: () => void;
  onUnpublish?: () => void;
  onPublish?: () => void;
  onSubmit?: () => void;
  onDuplicate?: () => void;
  busy?: boolean;
};

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

/**
 * Instagram-style post lightbox.
 * Mobile: full-screen stacked (header → media → caption → sticky actions).
 * Desktop: media | sidebar.
 */
export function PostLightbox({
  post,
  onClose,
  onEdit,
  onPreview,
  onDelete,
  onSchedule,
  onUnpublish,
  onPublish,
  onSubmit,
  onDuplicate,
  busy = false,
}: Props): React.ReactElement | null {
  const tp = useTranslations('AdminPastoral');
  const th = useTranslations('Home');
  const titleId = useId();
  const [index, setIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && post.media.length > 1) {
        setIndex((i) => (i + 1) % post.media.length);
      }
      if (e.key === 'ArrowLeft' && post.media.length > 1) {
        setIndex((i) => (i - 1 + post.media.length) % post.media.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose, post.media.length]);

  if (!mounted) return null;

  const media = post.media[index] ?? post.media[0];
  const author = post.authorLabel || th('postChurch');
  const caption = post.summary || post.body || '';
  const when = formatWhen(post.publishedAt || post.updatedAt);

  const goPrev = () =>
    setIndex((i) => (i - 1 + post.media.length) % post.media.length);
  const goNext = () => setIndex((i) => (i + 1) % post.media.length);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current == null || post.media.length < 2) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 48) return;
    if (delta < 0) goNext();
    else goPrev();
  };

  const header = (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 py-2.5">
      <button
        type="button"
        className="inline-flex rounded-full p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring sm:hidden"
        aria-label={tp('close')}
        onClick={onClose}
      >
        <Icon name="close" size={20} />
      </button>
      <ChurchPostAvatar
        author={{ kind: 'church', label: author }}
        fallbackLabel={author}
      />
      <div className="min-w-0 flex-1">
        <p
          id={titleId}
          className="truncate text-sm font-semibold text-foreground"
        >
          {author}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {post.contentType} · {post.status}
        </p>
      </div>
      <Menu
        align="end"
        trigger={
          <button
            type="button"
            className="rounded-full p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring"
            aria-label={th('postMenu')}
          >
            <Icon name="more-horizontal" size={22} />
          </button>
        }
      >
        <MenuItem onClick={onEdit}>{tp('postsActionEdit')}</MenuItem>
        <MenuItem onClick={onPreview}>{tp('postsActionPreview')}</MenuItem>
        {onPublish ? (
          <MenuItem onClick={onPublish}>{tp('publishNow')}</MenuItem>
        ) : null}
        {onSubmit ? (
          <MenuItem onClick={onSubmit}>{tp('sendForApproval')}</MenuItem>
        ) : null}
        {onSchedule ? (
          <MenuItem onClick={onSchedule}>{tp('postsActionSchedule')}</MenuItem>
        ) : null}
        {onDuplicate ? (
          <MenuItem onClick={onDuplicate}>{tp('postsActionDuplicate')}</MenuItem>
        ) : null}
        {onUnpublish ? (
          <MenuItem onClick={onUnpublish}>{tp('postsActionUnpublish')}</MenuItem>
        ) : null}
        {onDelete ? (
          <>
            <MenuSeparator />
            <MenuItem destructive onClick={onDelete}>
              {tp('postsActionDelete')}
            </MenuItem>
          </>
        ) : null}
      </Menu>
      <button
        type="button"
        className="hidden rounded-full p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring sm:inline-flex"
        aria-label={tp('close')}
        onClick={onClose}
      >
        <Icon name="close" size={18} />
      </button>
    </header>
  );

  const mediaPane = (
    <div
      className="relative flex aspect-square w-full shrink-0 items-center justify-center bg-black sm:aspect-auto sm:min-h-0 sm:flex-1"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {media ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={media.url}
          alt={media.altText ?? ''}
          className="h-full w-full object-contain"
          draggable={false}
        />
      ) : (
        <p className="px-6 text-center text-sm text-white/70">{post.title}</p>
      )}
      {post.media.length > 1 ? (
        <>
          <button
            type="button"
            className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white focus-ring"
            aria-label={th('carouselDot', { n: Math.max(1, index) })}
            onClick={goPrev}
          >
            <Icon name="chevron-left" size={22} />
          </button>
          <button
            type="button"
            className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white focus-ring"
            aria-label={th('carouselDot', { n: index + 2 })}
            onClick={goNext}
          >
            <Icon name="chevron-right" size={22} />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {post.media.map((m, i) => (
              <button
                key={m.id}
                type="button"
                aria-label={th('carouselDot', { n: i + 1 })}
                className={
                  'h-2 w-2 rounded-full focus-ring ' +
                  (i === index ? 'bg-white' : 'bg-white/40')
                }
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );

  const body = (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
      <div className="flex items-center gap-4 pb-2">
        <span className="inline-flex p-1 text-muted-foreground" aria-hidden>
          <Icon name="praying-hands" size={24} />
        </span>
        <span className="inline-flex p-1 text-muted-foreground" aria-hidden>
          <Icon name="chat" size={24} />
        </span>
        <span className="inline-flex p-1 text-muted-foreground" aria-hidden>
          <Icon name="share" size={24} />
        </span>
        <span className="flex-1" />
        <span className="inline-flex p-1 text-muted-foreground" aria-hidden>
          <Icon name="bookmark" size={24} />
        </span>
      </div>
      <p className="text-sm text-foreground">
        <span className="font-semibold">{author}</span>{' '}
        <span className="font-medium">{post.title}</span>
        {caption ? (
          <>
            {' '}
            <span className="text-foreground/90">{caption}</span>
          </>
        ) : null}
      </p>
      {when ? (
        <p className="mt-2 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
          {when}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        {tp('lightboxCommentsHint')}
      </p>
    </div>
  );

  const footer = (
    <div
      className="shrink-0 border-t border-border bg-surface px-3 pt-2"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex gap-2">
        {onPublish ? (
          <Button
            type="button"
            size="md"
            variant="gold"
            className="flex-1"
            disabled={busy}
            onClick={onPublish}
          >
            {tp('publishNow')}
          </Button>
        ) : (
          <Button
            type="button"
            size="md"
            variant="gold"
            className="flex-1"
            disabled={busy}
            onClick={onEdit}
          >
            {tp('postsActionEdit')}
          </Button>
        )}
        <Button
          type="button"
          size="md"
          variant="secondary"
          className="flex-1"
          disabled={busy}
          onClick={onPublish ? onEdit : onPreview}
        >
          {onPublish ? tp('postsActionEdit') : tp('postsActionPreview')}
        </Button>
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/85 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-surface shadow-2xl sm:h-[min(90dvh,720px)] sm:flex-row sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile: header → media → scroll body → footer */}
        <div className="flex min-h-0 flex-1 flex-col sm:hidden">
          {header}
          {mediaPane}
          {body}
          {footer}
        </div>

        {/* Desktop: media | sidebar */}
        <div className="hidden min-h-0 flex-1 sm:flex">
          {mediaPane}
          <aside className="flex w-[22rem] shrink-0 flex-col border-l border-border">
            {header}
            {body}
            {footer}
          </aside>
        </div>
      </div>
    </div>,
    document.body,
  );
}
