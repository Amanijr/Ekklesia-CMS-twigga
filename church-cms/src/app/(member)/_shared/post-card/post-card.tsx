'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { useToast } from '@/app/_ekklesia/ui';
import { PostCardView } from '@/app/_ekklesia/member-surfaces';
import type { MemberFeedItem } from '../api-types';
import { ShareSheet } from '../share';
import { PostDetailModal } from './post-detail-modal';
import type { FeedReactionCode } from './reaction-state';

type LocalEngagement = {
  reactionTotal: number;
  commentTotal: number;
  myReaction: FeedReactionCode | null;
  saved: boolean;
  showCounts: boolean;
};

function asReaction(value: string | null | undefined): FeedReactionCode | null {
  if (
    value === 'like' ||
    value === 'amen' ||
    value === 'encouraging' ||
    value === 'inspired' ||
    value === 'thankful'
  ) {
    return value;
  }
  return null;
}

function reactionBase(item: MemberFeedItem): string {
  return item.source === 'member_post'
    ? `/api/v1/member/posts/${item.sourceId}/reactions`
    : `/api/v1/member/pastoral/contents/${item.sourceId}/reactions?view=summary`;
}

/** Live Home PostCard — member APIs wired onto the shared presentational view. */
export function PostCard({
  item,
  onOpenPost,
  priority = false,
}: {
  item: MemberFeedItem;
  /** Opens the Instagram-style feed viewer for this post. */
  onOpenPost?: () => void;
  priority?: boolean;
}): React.ReactElement {
  const t = useTranslations('Home');
  const { push } = useToast();
  const policy = item.engagementPolicy;
  const [engagement, setEngagement] = useState<LocalEngagement>(() => ({
    reactionTotal: item.engagement?.reactionTotal ?? 0,
    commentTotal: item.engagement?.commentTotal ?? 0,
    myReaction: asReaction(item.engagement?.myReaction),
    saved: Boolean(item.engagement?.saved),
    showCounts:
      item.source === 'member_post'
        ? false
        : item.engagement?.showCounts !== false,
  }));
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const setReaction = async (next: FeedReactionCode | null) => {
    const prev = engagement;
    const delta =
      prev.myReaction == null && next != null
        ? 1
        : prev.myReaction != null && next == null
          ? -1
          : 0;
    setEngagement({
      ...prev,
      myReaction: next,
      reactionTotal: Math.max(0, prev.reactionTotal + delta),
    });
    try {
      if (next == null) {
        const summary = await apiFetch<{
          reactionTotal: number;
          myReaction: string | null;
        }>(reactionBase(item), { method: 'DELETE' });
        setEngagement((e) => ({
          ...e,
          reactionTotal: summary.reactionTotal,
          myReaction: asReaction(summary.myReaction),
          showCounts: item.source === 'member_post' ? false : e.showCounts,
        }));
      } else {
        const summary = await apiFetch<{
          reactionTotal: number;
          myReaction: string | null;
        }>(reactionBase(item), {
          method: 'PUT',
          json: { reactionCode: next },
        });
        setEngagement((e) => ({
          ...e,
          reactionTotal: summary.reactionTotal,
          myReaction: asReaction(summary.myReaction),
          showCounts: item.source === 'member_post' ? false : e.showCounts,
        }));
      }
    } catch (err) {
      setEngagement(prev);
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('reactionError'),
      });
    }
  };

  const toggleSave = async () => {
    if (item.source !== 'pastoral') return;
    const prev = engagement;
    const nextSaved = !prev.saved;
    setEngagement({ ...prev, saved: nextSaved });
    try {
      if (nextSaved) {
        await apiFetch(
          `/api/v1/member/pastoral/contents/${item.sourceId}/bookmark`,
          { method: 'POST' },
        );
        push({
          tone: 'success',
          message: t('savedToLibrary'),
          actionHref: '/spiritual-growth?category=library',
          actionLabel: t('viewLibrary'),
        });
      } else {
        await apiFetch(
          `/api/v1/member/pastoral/contents/${item.sourceId}/bookmark`,
          { method: 'DELETE' },
        );
      }
    } catch (err) {
      setEngagement(prev);
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('saveError'),
      });
    }
  };

  return (
    <>
      <PostCardView
        item={item}
        interactive
        engagement={engagement}
        onReactionChange={(next) => void setReaction(next)}
        onToggleSave={() => void toggleSave()}
        onOpenComments={() => setCommentsOpen(true)}
        onShare={() => setShareOpen(true)}
        onOpenPost={onOpenPost}
        priority={priority}
      />
      {policy?.commentsEnabled &&
      (item.source === 'pastoral' || item.source === 'member_post') ? (
        <PostDetailModal
          open={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          item={item}
          engagement={engagement}
          onReactionChange={(next) => void setReaction(next)}
          onToggleSave={() => void toggleSave()}
          onShare={() => setShareOpen(true)}
          onCommentTotalChange={(total) =>
            setEngagement((e) => ({ ...e, commentTotal: total }))
          }
        />
      ) : null}
      {item.source === 'pastoral' && policy?.shareEnabled ? (
        <ShareSheet
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          contentId={item.sourceId}
        />
      ) : null}
    </>
  );
}
