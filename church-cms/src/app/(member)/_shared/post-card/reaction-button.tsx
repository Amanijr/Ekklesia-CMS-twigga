'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '@/app/_ekklesia/icons';
import { usePrefersReducedMotion } from '@/app/_ekklesia/brand/use-prefers-reduced-motion';
import {
  nextReactionState,
  type FeedReactionCode,
} from './reaction-state';

const HOLD_MS = 450;
const HINT_KEY = 'ekklesia.reactionHintSeen';

const REACTION_ICONS: Record<FeedReactionCode, IconName> = {
  amen: 'praying-hands',
  encouraging: 'heart',
  inspired: 'sun',
  thankful: 'star',
};

const ALL_CODES: FeedReactionCode[] = [
  'amen',
  'encouraging',
  'inspired',
  'thankful',
];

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
  const sg = useTranslations('SpiritualGrowth');
  const reducedMotion = usePrefersReducedMotion();
  const menuId = useId();
  const [trayOpen, setTrayOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const timerRef = useRef<number | null>(null);
  const holdFired = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const amenRef = useRef<HTMLButtonElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(HINT_KEY)) setShowHint(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!trayOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setTrayOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTrayOpen(false);
        amenRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    const first = trayRef.current?.querySelector<HTMLElement>('[role="menuitemradio"]');
    first?.focus();
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [trayOpen]);

  const clearTimer = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const markHintSeen = () => {
    setShowHint(false);
    try {
      window.localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  const apply = async (next: FeedReactionCode | null) => {
    setPending(true);
    if (!reducedMotion) {
      setPulse(true);
      window.setTimeout(() => setPulse(false), 180);
    }
    try {
      await onChange(next);
    } finally {
      setPending(false);
      setTrayOpen(false);
      markHintSeen();
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || pending || e.button === 2) return;
    holdFired.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      holdFired.current = true;
      setTrayOpen(true);
      markHintSeen();
    }, HOLD_MS);
  };

  const onPointerUp = () => {
    clearTimer();
    if (holdFired.current || disabled || pending) return;
    void apply(nextReactionState(myReaction, { type: 'tap' }));
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (disabled || pending) return;
    setTrayOpen(true);
    markHintSeen();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || pending) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void apply(nextReactionState(myReaction, { type: 'tap' }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setTrayOpen(true);
      markHintSeen();
    } else if (e.key === 'Escape') {
      setTrayOpen(false);
    }
  };

  const active = myReaction != null;
  const icon = myReaction ? REACTION_ICONS[myReaction] : 'praying-hands';
  const label = myReaction
    ? sg(`reaction.${myReaction}`)
    : t('amen');

  return (
    <div ref={rootRef} className="relative inline-flex flex-col items-start">
      <div className="inline-flex items-center gap-1">
        <button
          ref={amenRef}
          type="button"
          className={[
            'inline-flex items-center gap-1.5 rounded-sm p-1.5 text-xs font-medium focus-ring',
            active
              ? 'text-[color:var(--brand-gold-ink)]'
              : 'text-muted-foreground hover:text-[color:var(--brand-gold-ink)]',
          ]
            .filter(Boolean)
            .join(' ')}
          style={
            pulse && !reducedMotion
              ? { animation: 'ek-react-pulse 180ms ease-out' }
              : undefined
          }
          aria-label={label}
          aria-pressed={active}
          aria-haspopup="menu"
          aria-expanded={trayOpen}
          aria-controls={trayOpen ? menuId : undefined}
          disabled={disabled || pending}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={clearTimer}
          onPointerCancel={clearTimer}
          onContextMenu={onContextMenu}
          onKeyDown={onKeyDown}
        >
          <Icon name={icon} size={22} />
          {showCounts && reactionTotal > 0 ? (
            <span className="tabular-nums text-muted-foreground">
              {reactionTotal}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className="rounded-sm p-1 text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring"
          aria-label={t('moreReactions')}
          disabled={disabled || pending}
          onClick={() => {
            setTrayOpen(true);
            markHintSeen();
          }}
        >
          <Icon name="chevron-up" size={14} />
        </button>
      </div>

      {showHint ? (
        <p className="mt-1 text-[0.65rem] text-muted-foreground">
          {t('reactionHint')}
        </p>
      ) : null}

      {trayOpen ? (
        <div
          ref={trayRef}
          id={menuId}
          role="menu"
          aria-label={t('moreReactions')}
          className="absolute bottom-full left-0 z-20 mb-2 flex gap-1 rounded-xl border border-border bg-surface p-1.5 shadow-md"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setTrayOpen(false);
              amenRef.current?.focus();
            }
          }}
        >
          {ALL_CODES.map((code) => {
            const selected = myReaction === code;
            return (
              <button
                key={code}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={[
                  'inline-flex h-9 w-9 items-center justify-center rounded-lg focus-ring',
                  selected
                    ? 'bg-[color:var(--brand-gold)] text-[color:var(--brand-ink)]'
                    : 'text-muted-foreground hover:bg-surface-muted',
                ].join(' ')}
                onClick={() =>
                  void apply(nextReactionState(myReaction, { type: 'pick', code }))
                }
              >
                <Icon name={REACTION_ICONS[code]} size={16} />
                <span className="sr-only">{sg(`reaction.${code}`)}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
