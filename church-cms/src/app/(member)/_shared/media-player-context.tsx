'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { apiFetch } from '@/app/_ekklesia/session';

export interface PlayingMedia {
  contentId: string;
  title: string;
  href: string;
  mediaAssetId: string;
  url: string;
  kind: 'audio' | 'video';
  contentType: string | null;
  positionSeconds: number;
}

interface MediaPlayerContextValue {
  current: PlayingMedia | null;
  playing: boolean;
  play: (media: PlayingMedia) => void;
  pause: () => void;
  resume: () => void;
  close: () => void;
  seek: (seconds: number) => void;
}

const MediaPlayerContext = createContext<MediaPlayerContextValue | null>(null);

export function useMediaPlayer(): MediaPlayerContextValue {
  const ctx = useContext(MediaPlayerContext);
  if (!ctx) {
    throw new Error('useMediaPlayer must be used within MediaPlayerProvider');
  }
  return ctx;
}

export function useOptionalMediaPlayer(): MediaPlayerContextValue | null {
  return useContext(MediaPlayerContext);
}

/**
 * Persistent sermon/audio player — continues while navigating member routes.
 */
export function MediaPlayerProvider({
  children,
}: {
  children: ReactNode;
}): React.ReactElement {
  const [current, setCurrent] = useState<PlayingMedia | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const saveTimer = useRef<number | null>(null);

  const persistProgress = useCallback(
    (contentId: string, positionSeconds: number, mediaAssetId: string) => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        void apiFetch(`/api/v1/member/pastoral/contents/${contentId}/activity`, {
          method: 'PUT',
          json: {
            status: 'in_progress',
            positionSeconds: Math.floor(positionSeconds),
            lastMediaAssetId: mediaAssetId,
          },
        }).catch(() => {
          /* best-effort */
        });
      }, 1200);
    },
    [],
  );

  const play = useCallback((media: PlayingMedia) => {
    setCurrent(media);
    setPlaying(true);
  }, []);

  const pause = useCallback(() => setPlaying(false), []);
  const resume = useCallback(() => {
    if (current) setPlaying(true);
  }, [current]);

  const close = useCallback(() => {
    setPlaying(false);
    setCurrent(null);
  }, []);

  const seek = useCallback((seconds: number) => {
    setCurrent((prev) =>
      prev ? { ...prev, positionSeconds: Math.max(0, seconds) } : prev,
    );
  }, []);

  useEffect(() => {
    const el =
      current?.kind === 'video' ? videoRef.current : audioRef.current;
    if (!el || !current) return;
    el.src = current.url;
    el.currentTime = current.positionSeconds;
    if (playing) {
      void el.play().catch(() => setPlaying(false));
    } else {
      el.pause();
    }
  }, [current?.url, current?.kind, playing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el =
      current?.kind === 'video' ? videoRef.current : audioRef.current;
    if (!el || !current) return;
    const onTime = (): void => {
      const t = el.currentTime;
      setCurrent((prev) =>
        prev ? { ...prev, positionSeconds: t } : prev,
      );
      persistProgress(current.contentId, t, current.mediaAssetId);
    };
    const onEnded = (): void => {
      setPlaying(false);
      void apiFetch(
        `/api/v1/member/pastoral/contents/${current.contentId}/activity`,
        {
          method: 'PUT',
          json: {
            status: 'completed',
            positionSeconds: Math.floor(el.duration || current.positionSeconds),
            lastMediaAssetId: current.mediaAssetId,
          },
        },
      ).catch(() => undefined);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
    };
  }, [current?.contentId, current?.mediaAssetId, current?.kind, persistProgress]);

  const value = useMemo(
    () => ({ current, playing, play, pause, resume, close, seek }),
    [current, playing, play, pause, resume, close, seek],
  );

  return (
    <MediaPlayerContext.Provider value={value}>
      {children}
      {/* Hidden media elements driven by the mini player */}
      <audio ref={audioRef} className="hidden" preload="metadata" />
      <video ref={videoRef} className="hidden" preload="metadata" playsInline />
      {current ? <MiniPlayerBar /> : null}
    </MediaPlayerContext.Provider>
  );
}

function MiniPlayerBar(): React.ReactElement | null {
  const t = useTranslations('SpiritualGrowth');
  const { current, playing, pause, resume, close } = useMediaPlayer();
  if (!current) return null;

  return (
    <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mx-auto w-full max-w-lg px-3 lg:bottom-4">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2 shadow-pop">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => (playing ? pause() : resume())}
        >
          {playing ? t('pause') : t('play')}
        </Button>
        <Link href={current.href} className="min-w-0 flex-1 focus-ring rounded-sm">
          <span className="block text-xs text-muted-foreground">{t('nowPlaying')}</span>
          <span className="block truncate text-sm font-medium text-foreground">
            {current.title}
          </span>
        </Link>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={t('closePlayer')}
          onClick={close}
        >
          <Icon name="close" size={16} />
        </Button>
      </div>
    </div>
  );
}
