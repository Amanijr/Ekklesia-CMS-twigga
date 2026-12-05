'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import type { MemberFeedItem } from '../api-types';
import { PostCard } from './post-card';

type Props = {
  open: boolean;
  items: ReadonlyArray<MemberFeedItem>;
  startKey: string;
  onClose: () => void;
  /** Fired when the user scrolls near the last few posts (lazy-load hook). */
  onNearEnd?: () => void;
};

/**
 * Instagram-style fullscreen post viewer.
 * Vertical snap-scroll through feed posts; X closes. Media carousels stay horizontal.
 */
export function FeedPostViewer({
  open,
  items,
  startKey,
  onClose,
  onNearEnd,
}: Props): ReactElement | null {
  const t = useTranslations('Home');
  const tCommon = useTranslations('Common');
  const titleId = useId();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const nearEndSent = useRef(false);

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
      nearEndSent.current = false;
      return;
    }
    const root = scrollerRef.current;
    if (!root) return;
    const target = root.querySelector<HTMLElement>(
      `[data-feed-key="${CSS.escape(startKey)}"]`,
    );
    if (target) {
      target.scrollIntoView({ block: 'start' });
    }
    // Only jump on open / start post — not when lazy-load appends items.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [open, startKey]);

  useEffect(() => {
    if (!open || !onNearEnd) return;
    const root = scrollerRef.current;
    if (!root) return;
    const onScroll = () => {
      const remaining =
        root.scrollHeight - root.scrollTop - root.clientHeight;
      if (remaining < root.clientHeight * 1.5) {
        if (!nearEndSent.current) {
          nearEndSent.current = true;
          onNearEnd();
        }
      } else {
        nearEndSent.current = false;
      }
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [open, onNearEnd, items.length]);

  if (!mounted || !open || items.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <h2 id={titleId} className="sr-only">
        {t('feedViewerTitle')}
      </h2>

      <button
        type="button"
        onClick={onClose}
        className="absolute right-3 top-3 z-[90] inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white focus-ring"
        aria-label={tCommon('close')}
      >
        <Icon name="close" size={22} />
      </button>

      <div
        ref={scrollerRef}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain"
      >
        {items.map((item) => (
          <section
            key={item.key}
            data-feed-key={item.key}
            className="flex h-dvh w-full snap-start snap-always flex-col justify-center px-0 py-0"
          >
            <div className="mx-auto flex h-full w-full max-w-lg flex-col justify-center overflow-y-auto bg-background text-foreground">
              {/* Already open — media/caption taps stay in the viewer. */}
              <PostCard item={item} onOpenPost={() => undefined} />
            </div>
          </section>
        ))}
      </div>
    </div>,
    document.body,
  );
}
