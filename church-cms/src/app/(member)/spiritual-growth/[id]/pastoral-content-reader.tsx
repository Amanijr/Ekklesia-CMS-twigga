'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, EmptyState, Skeleton, Textarea } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import {
  ReaderBodyView,
  type SurfacePost,
} from '@/app/_ekklesia/member-surfaces';
import { resolveTextPostBackground } from '@/modules/pastoral/text-post-backgrounds';
import { CommentThread } from '../../_shared/comments';
import { ShareSheet } from '../../_shared/share';
import { useOptionalMediaPlayer } from '../../_shared/media-player-context';

interface MediaLink {
  id: string;
  mediaAssetId: string | null;
  role: string;
  sortOrder: number;
  url: string;
  contentType: string | null;
  kind: string;
  durationSeconds: number | null;
  originalFileName: string | null;
  posterUrl?: string | null;
  altText?: string | null;
  external?: {
    provider: string;
    id: string;
    url: string | null;
  } | null;
}

interface Activity {
  bookmarked: boolean;
  progress: {
    status: string;
    positionSeconds: number;
    lastMediaAssetId: string | null;
    completedAt: string | null;
    updatedAt: string;
  } | null;
  reflection: { body: string; updatedAt: string } | null;
}

type ReactionCode = 'like' | 'amen' | 'encouraging' | 'inspired' | 'thankful';

interface EngagementComment {
  id: string;
  displayName: string;
  parentId: string | null;
  body: string | null;
  status: string;
  isMine: boolean;
  createdAt: string;
}

interface Engagement {
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  shareEnabled?: boolean;
  reactions: {
    counts: Record<ReactionCode, number>;
    mine: ReactionCode | null;
  };
  comments: EngagementComment[];
}

interface PastoralContentDetail {
  id: string;
  contentType: string;
  title: string;
  summary: string | null;
  body: string | null;
  verseText: string | null;
  bibleTranslation: string | null;
  scriptureReferences: string[];
  reflectionQuestions: string[];
  prayerPoints: string[];
  speakerName: string | null;
  sermonDate: string | null;
  authorLabel: string | null;
  publishedAt: string | null;
  editedAt?: string | null;
  shareEnabled?: boolean;
  textBackgroundId?: string | null;
  media: MediaLink[];
  activity: Activity;
  engagement?: Engagement;
}

const REACTION_CODES: ReactionCode[] = [
  'like',
  'amen',
  'encouraging',
  'inspired',
  'thankful',
];

function toSurfacePost(data: PastoralContentDetail): SurfacePost {
  const hasImageMedia = data.media.some(
    (m) => m.kind === 'image' || Boolean(m.posterUrl),
  );
  const textBg = hasImageMedia
    ? null
    : resolveTextPostBackground(data.textBackgroundId);
  return {
    source: 'pastoral',
    sourceId: data.id,
    contentType: data.contentType,
    title: data.title,
    summary: data.summary,
    bodyPreview: data.body,
    body: data.body,
    verseText: data.verseText,
    bibleTranslation: data.bibleTranslation,
    speakerName: data.speakerName,
    sermonDate: data.sermonDate,
    scriptureReferences: data.scriptureReferences,
    prayerPoints: data.prayerPoints,
    reflectionQuestions: data.reflectionQuestions,
    publishedAt: data.publishedAt ?? '',
    editedAt: data.editedAt ?? null,
    href: `/spiritual-growth/${data.id}`,
    coverUrl: null,
    textBackgroundId: textBg?.id ?? null,
    textBackground: textBg
      ? { id: textBg.id, color: textBg.color, ink: textBg.ink }
      : null,
    authorLabel: data.authorLabel,
    sourceLabel: data.authorLabel ?? '',
    media: data.media.map((m) => ({
      id: m.id,
      mediaAssetId: m.mediaAssetId,
      role: m.role,
      url: m.url,
      kind: m.kind,
      contentType: m.contentType,
      posterUrl: m.posterUrl,
      altText: m.altText,
      durationSeconds: m.durationSeconds,
      originalFileName: m.originalFileName,
      external: m.external,
    })),
  };
}

export function PastoralContentReader({
  contentId,
}: {
  contentId: string;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const player = useOptionalMediaPlayer();
  const [data, setData] = useState<PastoralContentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reflection, setReflection] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const row = await apiFetch<PastoralContentDetail>(
        `/api/v1/member/pastoral/contents/${contentId}`,
      );
      setData(row);
      setReflection(row.activity.reflection?.body ?? '');
    } catch (e) {
      setData(null);
      setError(e instanceof ApiError ? e.message : t('loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [contentId, t]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (loading && !data) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pb-8">
        <Skeleton size="line" className="w-24" />
        <Skeleton size="heading" className="w-3/4" />
        <Skeleton size="block" className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        icon="book"
        tone="peach"
        title={t('notFoundTitle')}
        description={error ?? t('notFoundBody')}
        action={
          <Link href="/spiritual-growth">
            <Button variant="secondary" size="sm">
              {t('backHub')}
            </Button>
          </Link>
        }
      />
    );
  }

  const copyVerse = async (): Promise<void> => {
    if (!data.verseText) return;
    const text = [data.verseText, data.bibleTranslation]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  const toggleBookmark = async (): Promise<void> => {
    setBusy('bookmark');
    try {
      if (data.activity.bookmarked) {
        await apiFetch(
          `/api/v1/member/pastoral/contents/${contentId}/bookmark`,
          { method: 'DELETE' },
        );
        setData({
          ...data,
          activity: { ...data.activity, bookmarked: false },
        });
      } else {
        await apiFetch(
          `/api/v1/member/pastoral/contents/${contentId}/bookmark`,
          { method: 'POST' },
        );
        setData({
          ...data,
          activity: { ...data.activity, bookmarked: true },
        });
      }
    } finally {
      setBusy(null);
    }
  };

  const markComplete = async (): Promise<void> => {
    setBusy('complete');
    try {
      const activity = await apiFetch<Activity>(
        `/api/v1/member/pastoral/contents/${contentId}/activity`,
        { method: 'PUT', json: { status: 'completed' } },
      );
      setData({ ...data, activity });
    } finally {
      setBusy(null);
    }
  };

  const saveReflection = async (): Promise<void> => {
    if (!reflection.trim()) return;
    setBusy('reflection');
    try {
      const activity = await apiFetch<Activity>(
        `/api/v1/member/pastoral/contents/${contentId}/reflection`,
        { method: 'PUT', json: { body: reflection.trim() } },
      );
      setData({ ...data, activity });
      setReflectionSaved(true);
      window.setTimeout(() => setReflectionSaved(false), 1600);
    } finally {
      setBusy(null);
    }
  };

  const applyEngagement = (engagement: Engagement): void => {
    setData((prev) => (prev ? { ...prev, engagement } : prev));
  };

  const setReaction = async (code: ReactionCode): Promise<void> => {
    if (!data.engagement?.reactionsEnabled) return;
    setBusy(`react-${code}`);
    try {
      if (data.engagement.reactions.mine === code) {
        const engagement = await apiFetch<Engagement>(
          `/api/v1/member/pastoral/contents/${contentId}/reactions`,
          { method: 'DELETE' },
        );
        applyEngagement(engagement);
      } else {
        const engagement = await apiFetch<Engagement>(
          `/api/v1/member/pastoral/contents/${contentId}/reactions`,
          { method: 'PUT', json: { reactionCode: code } },
        );
        applyEngagement(engagement);
      }
    } finally {
      setBusy(null);
    }
  };

  const engagement = data.engagement;
  const resumeSeconds = data.activity.progress?.positionSeconds ?? 0;
  const surfaceItem = toSurfacePost(data);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 pb-24">
      <Link
        href="/spiritual-growth"
        className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
      >
        <Icon name="arrow-left" size={16} />
        {t('backHub')}
      </Link>

      <ReaderBodyView
        item={surfaceItem}
        interactive
        className="flex flex-col gap-6 p-0"
        resumeFromSeconds={resumeSeconds}
        onPlayMedia={(m, kind) => {
          if (!m.mediaAssetId || !m.url) return;
          player?.play({
            contentId: data.id,
            title: data.title,
            href: `/spiritual-growth/${data.id}`,
            mediaAssetId: m.mediaAssetId,
            url: m.url,
            kind,
            contentType: m.contentType ?? null,
            positionSeconds: resumeSeconds,
          });
        }}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={busy === 'bookmark'}
              onClick={() => void toggleBookmark()}
            >
              {data.activity.bookmarked ? t('bookmarked') : t('bookmark')}
            </Button>
            {data.shareEnabled !== false &&
            data.engagement?.shareEnabled !== false ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setShareOpen(true)}
              >
                <Icon name="share" size={16} />
                {t('share')}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={busy === 'complete'}
              onClick={() => void markComplete()}
            >
              {data.activity.progress?.status === 'completed'
                ? t('completed')
                : t('markComplete')}
            </Button>
          </div>
        }
        verseActions={
          data.verseText ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void copyVerse()}
            >
              {copied ? t('copied') : t('copyVerse')}
            </Button>
          ) : null
        }
        footer={
          <>
            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-medium text-foreground">
                {t('privateReflection')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('privateReflectionHint')}
              </p>
              <Textarea
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                rows={4}
                maxLength={10_000}
                placeholder={t('privateReflectionPlaceholder')}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={busy === 'reflection'}
                disabled={!reflection.trim()}
                onClick={() => void saveReflection()}
              >
                {reflectionSaved ? t('reflectionSaved') : t('saveReflection')}
              </Button>
            </section>

            {engagement?.reactionsEnabled ? (
              <section className="flex flex-col gap-3">
                <h2 className="text-sm font-medium text-foreground">
                  {t('reactions')}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {REACTION_CODES.map((code) => {
                    const active = engagement.reactions.mine === code;
                    const count = engagement.reactions.counts[code] ?? 0;
                    return (
                      <Button
                        key={code}
                        type="button"
                        size="sm"
                        variant={active ? 'primary' : 'secondary'}
                        loading={busy === `react-${code}`}
                        onClick={() => void setReaction(code)}
                      >
                        {t(`reaction.${code}`)}
                        {count > 0 ? ` · ${count}` : ''}
                      </Button>
                    );
                  })}
                </div>
              </section>
            ) : null}

            {engagement?.commentsEnabled ? (
              <section className="flex flex-col gap-4">
                <h2 className="text-sm font-medium text-foreground">
                  {t('comments')}
                </h2>
                <CommentThread
                  contentId={contentId}
                  engagement={engagement}
                  onEngagement={applyEngagement}
                />
              </section>
            ) : null}
          </>
        }
      />
      {data.shareEnabled !== false &&
      data.engagement?.shareEnabled !== false ? (
        <ShareSheet
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          contentId={contentId}
        />
      ) : null}
    </div>
  );
}
