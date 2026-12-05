'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  PageHeader,
  Skeleton,
} from '@/app/_ekklesia/ui';
import type { MemberAnnouncement } from '../../_shared/api-types';

export function AnnouncementDetailClient({
  id,
}: {
  id: string;
}): React.ReactElement {
  const t = useTranslations('MemberAnnouncements');
  const [item, setItem] = useState<MemberAnnouncement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MemberAnnouncement>(
        `/api/v1/announcements/${id}`,
      );
      setItem(res);
    } catch (e) {
      setItem(null);
      setError(e instanceof ApiError ? e.message : t('loadFail'));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !item) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
        <Skeleton size="heading" className="w-64" />
        <Skeleton size="block" className="h-40 w-full" />
      </div>
    );
  }

  if (!item) {
    return (
      <EmptyState
        icon="bell"
        tone="peach"
        title={t('notFound')}
        description={error ?? t('notFoundBody')}
        action={
          <Link href="/announcements">
            <Button variant="secondary">{t('backList')}</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
      <PageHeader
        title={item.title}
        lede={
          item.publishedAt ? formatPublished(item.publishedAt) : undefined
        }
      />
      <article className="whitespace-pre-wrap rounded-2xl border border-border bg-surface p-5 text-sm leading-relaxed text-foreground shadow-card">
        {item.body}
      </article>
      <Link href="/announcements">
        <Button variant="ghost" size="sm" iconLeft="chevron-left">
          {t('backList')}
        </Button>
      </Link>
    </div>
  );
}

function formatPublished(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
