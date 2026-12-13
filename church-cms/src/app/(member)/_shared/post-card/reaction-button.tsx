'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import { usePrefersReducedMotion } from '@/app/_ekklesia/brand/use-prefers-reduced-motion';
import { cn } from '@/app/_ekklesia/ui/utils';
import {
  nextReactionState,
  type FeedReactionCode,
} from './reaction-state';

const BURST_MS = 850;

const SPARKS = [
  { x: '-0.55rem', y: '-1.1rem', delay: '40ms' },
  { x: '0.7rem', y: '-1.25rem', delay: '90ms' },
  { x: '-0.15rem', y: '-1.6rem', delay: '140ms' },
  { x: '0.35rem', y: '-0.85rem', delay: '60ms' },
] as const;

/** Shared hit target for Amen / like / comment / share / save. */
export const POST_ACTION_ICON_CLASS =
  'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-ring disabled:opacity-60';

/**
 * Heart (like) then the gold/white ichthys (Amen), one baseline with the row.
 */
export function ReactionButton({
  myReaction,
  reactionTotal,
  showCounts,
  disabled,
  onChange,
}: {
  myReaction: FeedReactionCode | null;
  reactionTotal: number;
  showCounts: boolean;
  disabled?: boolean;
  onChange: (next: FeedReactionCode | null) => Promise<void> | void;
}): React.ReactElement {
  const t = useTranslations('Home');
  const reducedMotion = usePrefersReducedMotion();
  const [pending, setPending] = useState(false);
  const [pulse, setPulse] = useState<'like' | 'amen' | null>(null);
  const [burst, setBurst] = useState(false);
  const burstTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimer.current != null) window.clearTimeout(burstTimer.current);
    };
  }, []);

  const playBurst = () => {
    if (reducedMotion) return;
    setBurst(true);
    setPulse('amen');
    if (burstTimer.current != null) window.clearTimeout(burstTimer.current);
    burstTimer.current = window.setTimeout(() => {
      setBurst(false);
      setPulse(null);
      burstTimer.current = null;
    }, BURST_MS);
  };

  const apply = async (next: FeedReactionCode | null, kind: 'like' | 'amen') => {
    setPending(true);
    if (kind === 'amen' && next === 'amen') playBurst();
    else if (!reducedMotion) {
      setPulse(kind);
      window.setTimeout(() => setPulse(null), 180);
    }
    try {
      await onChange(next);
    } finally {
      setPending(false);
    }
  };

  const tap = (code: 'like' | 'amen') => {
    if (disabled || pending) return;
    void apply(nextReactionState(myReaction, { type: 'pick', code }), code);
  };

  const onKeyDown =
    (code: 'like' | 'amen') => (e: KeyboardEvent<HTMLButtonElement>) => {
      if (disabled || pending) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        tap(code);
      }
    };

  const liked = myReaction === 'like';
  const amened = myReaction === 'amen';
  const busy = disabled || pending;

  return (
    <div className="inline-flex items-center">
      <button
        type="button"
        className={cn(
          POST_ACTION_ICON_CLASS,
          liked && 'text-[color:var(--brand-gold-ink)]',
        )}
        style={
          pulse === 'like' && !reducedMotion
            ? { animation: 'ek-react-pulse 180ms ease-out' }
            : undefined
        }
        aria-label={t('like')}
        aria-pressed={liked}
        disabled={busy}
        onClick={() => tap('like')}
        onKeyDown={onKeyDown('like')}
      >
        <Icon
          name="heart"
          size={24}
          fill={liked ? 'currentColor' : 'none'}
        />
      </button>

      <div className="relative inline-flex">
        <button
          type="button"
          className={POST_ACTION_ICON_CLASS}
          style={
            pulse === 'amen' && !reducedMotion
              ? { animation: 'ek-react-pulse 180ms ease-out' }
              : undefined
          }
          aria-label={t('amen')}
          aria-pressed={amened}
          title={t('amen')}
          disabled={busy}
          onClick={() => tap('amen')}
          onKeyDown={onKeyDown('amen')}
        >
          {/* Gold + white ichthys on light — not the black app tile. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/ekklesia-amen-mark.png"
            alt=""
            width={36}
            height={20}
            className={cn('block h-5 w-auto', amened && 'drop-shadow-sm')}
            decoding="async"
            draggable={false}
          />
        </button>

        {burst && !reducedMotion ? (
          <div
            className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2"
            aria-hidden="true"
          >
            <span className="ek-amen-burst absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-sm font-semibold tracking-wide text-[color:var(--brand-gold-ink)]">
              {t('amen')}
            </span>
            {SPARKS.map((spark, index) => (
              <span
                key={index}
                className="ek-amen-spark absolute left-1/2 top-0 h-1.5 w-1.5 rounded-full bg-[color:var(--brand-gold)]"
                style={{
                  ['--ek-spark-x' as string]: spark.x,
                  ['--ek-spark-y' as string]: spark.y,
                  animationDelay: spark.delay,
                }}
              />
            ))}
          </div>
        ) : null}

      </div>

      {showCounts && reactionTotal > 0 ? (
        <span className="ml-0.5 tabular-nums text-xs text-muted-foreground">
          {reactionTotal}
        </span>
      ) : null}
    </div>
  );
}
