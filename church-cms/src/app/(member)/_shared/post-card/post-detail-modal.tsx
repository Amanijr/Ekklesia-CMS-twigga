'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { ChurchPostAvatar } from '@/app/_ekklesia/member-surfaces';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Avatar,
  Button,
  Input,
  Skeleton,
  useToast,
} from '@/app/_ekklesia/ui';
import type { MemberFeedItem } from '../api-types';
import { ReactionButton } from './reaction-button';
import type { FeedReactionCode } from './reaction-state';

type CommentRow = {
  id: string;
  displayName: string;
  parentId: string | null;
  body: string | null;
  status?: string;
  isMine: boolean;
  createdAt: string;
};

type PastoralEngagement = {
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  comments: CommentRow[];
};

type MemberEngagement = {
  comments: CommentRow[];
  commentTotal: number;
};

type Props = {
  open: boolean;
  item: MemberFeedItem;
  onClose: () => void;
  engagement: {
    reactionTotal: number;
    commentTotal: number;
    myReaction: FeedReactionCode | null;
    saved: boolean;
    showCounts: boolean;
  };
  onReactionChange?: (next: FeedReactionCode | null) => void;
  onToggleSave?: () => void;
  onShare?: () => void;
  onCommentTotalChange?: (total: number) => void;
};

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

/**
 * Instagram-style post detail.
 * Wide: media left + comments right. Phone: media on top, comments panel extends below.
 * Opens from the feed comment / discuss control.
 * Visual reference: docs/ekklesia/visual-reference-post-detail.png
 */
export function PostDetailModal({
  open,
  item,
  onClose,
  engagement,
  onReactionChange,
  onToggleSave,
  onShare,
  onCommentTotalChange,
}: Props): ReactElement | null {
  const t = useTranslations('Home');
  const tSg = useTranslations('SpiritualGrowth');
  const tCommon = useTranslations('Common');
  const { push } = useToast();
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [repliesEnabled, setRepliesEnabled] = useState(true);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const composerRef = useRef<HTMLInputElement | null>(null);

  const author = item.author?.label ?? item.authorLabel ?? t('postChurch');
  const preview = item.summary || item.bodyPreview;
  const policy = item.engagementPolicy;
  const isPastoral = item.source === 'pastoral';
  const isMemberPost = item.source === 'member_post';
  const canComment = isPastoral || isMemberPost;

  const images =
    item.media?.filter((m) => m.kind === 'image' || Boolean(m.variants)) ?? [];
  const multiImage = images.length > 1;
  const coverMedia =
    images[carouselIndex] ??
    item.media?.find((m) => m.kind === 'image') ??
    item.media?.find((m) => m.posterUrl);
  const cover =
    coverMedia?.variants?.full ||
    coverMedia?.variants?.card ||
    coverMedia?.posterUrl ||
    item.coverUrl ||
    coverMedia?.url ||
    null;
  const textBg = !cover ? (item.textBackground ?? null) : null;
  const statusText = (preview || item.title || '').trim();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setDraft('');
      setReplyTo(null);
      setCarouselIndex(0);
      return;
    }
    if (!canComment) return;
    let cancelled = false;
    setLoading(true);
    const url = isMemberPost
      ? `/api/v1/member/posts/${item.sourceId}/comments`
      : `/api/v1/member/pastoral/contents/${item.sourceId}/comments`;
    void apiFetch<PastoralEngagement | MemberEngagement>(url)
      .then((data) => {
        if (cancelled) return;
        const list = (data.comments ?? []).filter(
          (c) => (c.status ?? 'visible') === 'visible',
        );
        setComments(list);
        if ('commentsEnabled' in data) {
          setCommentsEnabled(data.commentsEnabled !== false);
          setRepliesEnabled(data.repliesEnabled !== false);
        } else {
          setCommentsEnabled(true);
          setRepliesEnabled(true);
        }
        onCommentTotalChange?.(
          'commentTotal' in data
            ? data.commentTotal
            : list.filter((c) => !c.parentId).length,
        );
      })
      .catch(() => {
        if (!cancelled) {
          push({ tone: 'danger', message: t('commentsLoadError') });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    canComment,
    isMemberPost,
    item.sourceId,
    onCommentTotalChange,
    push,
    t,
  ]);

  const top = comments.filter((c) => !c.parentId);
  const repliesOf = useCallback(
    (parentId: string) => comments.filter((c) => c.parentId === parentId),
    [comments],
  );

  const submit = async () => {
    const body = draft.trim();
    if (!body || !canComment || !commentsEnabled) return;
    setBusy(true);
    try {
      const url = isMemberPost
        ? `/api/v1/member/posts/${item.sourceId}/comments`
        : `/api/v1/member/pastoral/contents/${item.sourceId}/comments`;
      const next = await apiFetch<PastoralEngagement | MemberEngagement>(url, {
        method: 'POST',
        json: replyTo ? { body, parentId: replyTo } : { body },
      });
      const list = (next.comments ?? []).filter(
        (c) => (c.status ?? 'visible') === 'visible',
      );
      setComments(list);
      onCommentTotalChange?.(
        'commentTotal' in next
          ? next.commentTotal
          : list.filter((c) => !c.parentId).length,
      );
      setDraft('');
      setReplyTo(null);
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('commentsLoadError'),
      });
    } finally {
      setBusy(false);
    }
  };

  const goPrev = () => {
    if (images.length < 2) return;
    setCarouselIndex((i) => (i - 1 + images.length) % images.length);
  };
  const goNext = () => {
    if (images.length < 2) return;
    setCarouselIndex((i) => (i + 1) % images.length);
  };

  const onTouchStart = (e: ReactTouchEvent) => {
    if (!multiImage) return;
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: ReactTouchEvent) => {
    if (!multiImage || touchStartX.current == null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) goNext();
    else goPrev();
  };

  if (!mounted || !open) return null;

  const mediaPane = (
    <div
      className="relative flex h-[38vh] w-full shrink-0 items-center justify-center bg-black sm:h-auto sm:min-h-0 sm:flex-1 sm:max-w-[58%]"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cover}
          alt={coverMedia?.altText ?? ''}
          className="max-h-full max-w-full object-contain"
          draggable={false}
        />
      ) : textBg && statusText ? (
        <div
          className="flex aspect-[4/5] w-full max-w-md items-center justify-center px-8 text-center md:max-h-full"
          style={{ backgroundColor: textBg.color, color: textBg.ink }}
        >
          <p className="whitespace-pre-wrap text-lg font-medium leading-snug md:text-xl">
            {statusText}
          </p>
        </div>
      ) : (
        <div className="flex aspect-square w-full max-w-sm items-center justify-center bg-surface-muted px-6 text-center text-sm text-muted-foreground">
          {item.title || preview || t('feedEmpty')}
        </div>
      )}

      {multiImage ? (
        <>
          <button
            type="button"
            className="absolute left-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white focus-ring"
            aria-label={t('carouselPrev')}
            onClick={goPrev}
          >
            <Icon name="chevron-left" size={20} />
          </button>
          <button
            type="button"
            className="absolute right-2 top-1/2 z-[1] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white focus-ring"
            aria-label={t('carouselNext')}
            onClick={goNext}
          >
            <Icon name="chevron-right" size={20} />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {images.map((m, i) => (
              <span
                key={m.id}
                className={[
                  'h-1.5 w-1.5 rounded-full',
                  i === carouselIndex ? 'bg-white' : 'bg-white/40',
                ].join(' ')}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );

  const commentsPane = (
    <div className="flex min-h-0 w-full flex-1 flex-col bg-background text-foreground sm:max-w-[min(26rem,42%)] sm:border-l sm:border-border">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2.5">
        <ChurchPostAvatar author={item.author} fallbackLabel={author} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{author}</p>
          <p className="truncate text-xs text-muted-foreground">
            {relativeTime(item.publishedAt)}
          </p>
        </div>
        <button
          type="button"
          className="rounded-sm p-1.5 text-muted-foreground hover:text-foreground focus-ring sm:hidden"
          aria-label={tCommon('close')}
          onClick={onClose}
        >
          <Icon name="close" size={20} />
        </button>
      </header>

      {/* Scroll: caption + comments */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {(item.title || preview) && !textBg ? (
          <div className="mb-4 flex gap-3 border-b border-border/60 pb-4">
            <ChurchPostAvatar author={item.author} fallbackLabel={author} />
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap text-sm">
                <span className="font-semibold">{author}</span>{' '}
                {item.title ? (
                  <span className="font-medium">{item.title} </span>
                ) : null}
                {preview ? (
                  <span className="text-foreground/90">{preview}</span>
                ) : null}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {relativeTime(item.publishedAt)}
              </p>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="flex flex-col gap-3">
            <Skeleton size="line" className="w-full" />
            <Skeleton size="block" className="h-16 w-full" />
            <Skeleton size="block" className="h-16 w-full" />
          </div>
        ) : !commentsEnabled ? (
          <p className="text-sm text-muted-foreground">{t('commentsDisabled')}</p>
        ) : top.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {tSg('noComments')}
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {top.map((c) => {
              const replies = repliesOf(c.id);
              return (
                <li key={c.id} className="flex flex-col gap-2">
                  <div className="flex gap-3">
                    <Avatar
                      name={c.displayName}
                      size="sm"
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-wrap text-sm">
                        <span className="font-semibold">{c.displayName}</span>{' '}
                        {c.body}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>{relativeTime(c.createdAt)}</span>
                        {repliesEnabled ? (
                          <button
                            type="button"
                            className="font-medium hover:text-foreground focus-ring rounded-sm"
                            onClick={() => {
                              setReplyTo(c.id);
                              composerRef.current?.focus();
                            }}
                          >
                            {tSg('reply')}
                          </button>
                        ) : null}
                      </div>
                      {replies.length > 0 ? (
                        <ul className="mt-2 flex flex-col gap-2 border-l border-border pl-3">
                          {replies.map((r) => (
                            <li key={r.id} className="flex gap-2">
                              <Avatar
                                name={r.displayName}
                                size="sm"
                                className="mt-0.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="whitespace-pre-wrap text-sm">
                                  <span className="font-semibold">
                                    {r.displayName}
                                  </span>{' '}
                                  {r.body}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {relativeTime(r.createdAt)}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Actions + composer (sticky bottom of panel) */}
      <div className="shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]">
        {policy?.reactionsEnabled ||
        policy?.commentsEnabled ||
        policy?.shareEnabled ? (
          <div className="flex items-center gap-1 px-2 pt-2">
            {policy?.reactionsEnabled ? (
              <ReactionButton
                myReaction={engagement.myReaction}
                reactionTotal={engagement.reactionTotal}
                showCounts={false}
                onChange={(next) => onReactionChange?.(next)}
              />
            ) : null}
            {policy?.commentsEnabled ? (
              <button
                type="button"
                className="inline-flex items-center rounded-sm p-1.5 text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring"
                aria-label={t('discuss')}
                onClick={() => composerRef.current?.focus()}
              >
                <Icon name="chat" size={22} />
              </button>
            ) : null}
            {policy?.shareEnabled && isPastoral ? (
              <button
                type="button"
                className="inline-flex items-center rounded-sm p-1.5 text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring"
                aria-label={t('share')}
                onClick={() => onShare?.()}
              >
                <Icon name="share" size={22} />
              </button>
            ) : null}
            <span className="flex-1" />
            {isPastoral ? (
              <button
                type="button"
                className={[
                  'inline-flex items-center rounded-sm p-1.5 focus-ring',
                  engagement.saved
                    ? 'text-[color:var(--brand-gold-ink)]'
                    : 'text-muted-foreground hover:text-[color:var(--brand-gold-ink)]',
                ].join(' ')}
                aria-label={engagement.saved ? t('saved') : t('save')}
                aria-pressed={engagement.saved}
                onClick={() => onToggleSave?.()}
              >
                <Icon name="bookmark" size={22} />
              </button>
            ) : null}
          </div>
        ) : null}

        {engagement.showCounts && engagement.reactionTotal > 0 ? (
          <p className="px-3 pt-1 text-sm font-semibold">
            {t('responsesCount', { count: engagement.reactionTotal })}
          </p>
        ) : null}

        <p className="px-3 pb-1 pt-0.5 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
          {relativeTime(item.publishedAt)}
        </p>

        {canComment && commentsEnabled ? (
          <div className="flex items-end gap-2 border-t border-border px-3 py-2">
            <div className="min-w-0 flex-1">
              {replyTo ? (
                <p className="mb-1 text-xs text-muted-foreground">
                  {tSg('replying')}{' '}
                  <button
                    type="button"
                    className="underline focus-ring rounded-sm"
                    onClick={() => setReplyTo(null)}
                  >
                    {tSg('cancelReply')}
                  </button>
                </p>
              ) : null}
              <Input
                ref={composerRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={isMemberPost ? 1000 : 2000}
                placeholder={
                  replyTo ? tSg('replyPlaceholder') : t('addComment')
                }
                className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void submit();
                  }
                }}
              />
            </div>
            <Button
              size="sm"
              variant="ghost"
              loading={busy}
              disabled={!draft.trim()}
              className="shrink-0 font-semibold text-[color:var(--brand-gold-ink)] disabled:opacity-40"
              onClick={() => void submit()}
            >
              {t('postAction')}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center sm:items-center sm:p-6"
      role="presentation"
    >
      {/* Dimmed backdrop — click closes; keeps this a window, not a page. */}
      <button
        type="button"
        aria-label={tCommon('close')}
        tabIndex={-1}
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <button
        type="button"
        onClick={onClose}
        className="absolute right-3 top-3 z-[90] hidden h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white focus-ring sm:inline-flex"
        aria-label={tCommon('close')}
      >
        <Icon name="close" size={22} />
      </button>

      {/*
        Window card: phone = bottom sheet; wide = centered side-by-side modal.
      */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-border bg-background shadow-2xl sm:h-[min(84dvh,40rem)] sm:flex-row sm:rounded-xl"
      >
        <h2 id={titleId} className="sr-only">
          {t('postDetailTitle')}
        </h2>
        {mediaPane}
        {commentsPane}
      </div>
    </div>,
    document.body,
  );
}
