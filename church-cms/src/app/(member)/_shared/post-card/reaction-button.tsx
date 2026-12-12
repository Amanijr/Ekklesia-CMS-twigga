'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { EkklesiaBrandMark } from '@/app/_ekklesia/brand/ekklesia-brand-mark';
import { usePrefersReducedMotion } from '@/app/_ekklesia/brand/use-prefers-reduced-motion';
import { cn } from '@/app/_ekklesia/ui/utils';
import {
  nextReactionState,
  type FeedReactionCode,
} from './reaction-state';

const COACH_KEY = 'ekklesia.amenCoachSeen';
const BURST_MS = 850;

const SPARKS = [
  { x: '-0.55rem', y: '-1.1rem', delay: '40ms' },
  { x: '0.7rem', y: '-1.25rem', delay: '90ms' },
  { x: '-0.15rem', y: '-1.6rem', delay: '140ms' },
  { x: '0.35rem', y: '-0.85rem', delay: '60ms' },
] as const;

/**
 * Instagram-simple Amen control: Ekklesia symbol tap toggles Amen.
 * Festive floating "Amen" on engage; one-time coach mark for meaning.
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
  const [pulse, setPulse] = useState(false);
  const [burst, setBurst] = useState(false);
  const [showCoach, setShowCoach] = useState(false);
  const amenRef = useRef<HTMLButtonElement>(null);
  const burstTimer = useRef<number | null>(null);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(COACH_KEY)) setShowCoach(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    return () => {
      if (burstTimer.current != null) window.clearTimeout(burstTimer.current);
    };
  }, []);

  const markCoachSeen = () => {
    setShowCoach(false);
    try {
      window.localStorage.setItem(COACH_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const playBurst = () => {
    if (reducedMotion) return;
    setBurst(true);
    setPulse(true);
    if (burstTimer.current != null) window.clearTimeout(burstTimer.current);
    burstTimer.current = window.setTimeout(() => {
      setBurst(false);
      setPulse(false);
      burstTimer.current = null;
    }, BURST_MS);
  };

  const apply = async (next: FeedReactionCode | null) => {
    setPending(true);
    const turningOn = next === 'amen';
    if (turningOn) playBurst();
    else if (!reducedMotion) {
      setPulse(true);
      window.setTimeout(() => setPulse(false), 180);
    }
    try {
      await onChange(next);
    } finally {
      setPending(false);
      markCoachSeen();
    }
  };

  const toggle = () => {
    if (disabled || pending) return;
    void apply(nextReactionState(myReaction, { type: 'tap' }));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || pending) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };

  const active = myReaction != null;
  const label = t('amen');

  return (
    <div className="relative inline-flex flex-col items-start">
      <div className="relative inline-flex items-center gap-1">
        <button
          ref={amenRef}
          type="button"
          className={cn(
            'relative inline-flex items-center gap-1.5 rounded-full p-1.5 focus-ring',
            active
              ? 'bg-[color:var(--brand-gold-tint)] ring-1 ring-[color:var(--brand-gold-soft)]'
              : 'hover:bg-surface-muted',
          )}
          style={
            pulse && !reducedMotion
              ? { animation: 'ek-react-pulse 180ms ease-out' }
              : undefined
          }
          aria-label={label}
          aria-pressed={active}
          disabled={disabled || pending}
          onClick={toggle}
          onKeyDown={onKeyDown}
        >
          <EkklesiaBrandMark mode="static" tone="dark" size={22} />
          {showCounts && reactionTotal > 0 ? (
            <span className="tabular-nums text-xs text-muted-foreground">
              {reactionTotal}
            </span>
          ) : null}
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

      {showCoach ? (
        <p className="mt-1 max-w-[10rem] text-[0.65rem] leading-snug text-muted-foreground">
          {t('tapToSayAmen')}
        </p>
      ) : null}
    </div>
  );
}
