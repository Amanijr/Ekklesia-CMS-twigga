'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import { Dialog, Skeleton } from '@/app/_ekklesia/ui';
import {
  CommentThread,
  type EngagementPayload,
} from './comment-thread';

export function CommentSheet({
  open,
  onClose,
  contentId,
  href,
  title,
}: {
  open: boolean;
  onClose: () => void;
  contentId: string;
  href: string;
  title?: string;
}): React.ReactElement | null {
  const t = useTranslations('Home');
  const [engagement, setEngagement] = useState<EngagementPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void apiFetch<EngagementPayload>(
      `/api/v1/member/pastoral/contents/${contentId}/comments`,
    )
      .then((data) => {
        if (!cancelled) setEngagement(data);
      })
      .catch(() => {
        if (!cancelled) setError(t('commentsLoadError'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, contentId, t]);

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title ?? t('commentsTitle')}
      sheetOnMobile
    >
      {loading ? (
        <div className="flex flex-col gap-3 py-2">
          <Skeleton size="line" className="w-full" />
          <Skeleton size="block" className="h-24 w-full" />
        </div>
      ) : error ? (
        <p className="text-sm text-muted-foreground">{error}</p>
      ) : engagement?.commentsEnabled === false ? (
        <p className="text-sm text-muted-foreground">{t('commentsDisabled')}</p>
      ) : engagement ? (
        <CommentThread
          contentId={contentId}
          engagement={engagement}
          onEngagement={setEngagement}
          href={href}
        />
      ) : null}
    </Dialog>
  );
}
