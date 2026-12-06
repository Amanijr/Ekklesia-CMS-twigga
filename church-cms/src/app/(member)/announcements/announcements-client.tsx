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
import type { MemberAnnouncement } from '../_shared/api-types';

export function AnnouncementsClient(): React.ReactElement {
  const t = useTranslations('MemberAnnouncements');
  const [items, setItems] = useState<MemberAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MemberAnnouncement[] | { data: MemberAnnouncement[] }>(
        '/api/v1/announcements',
      );
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res.data)
          ? res.data
          : [];
      setItems(list.filter((a) => a.status === 'published'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('loadFail'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-5">
      <PageHeader title={t('title')} lede={t('lede')} />

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton size="block" className="h-24 w-full" />
          <Skeleton size="block" className="h-24 w-full" />
        </div>
      ) : error ? (
        <EmptyState
          icon="bell"
          tone="peach"
          title={t('loadFail')}
          description={error}
          action={
            <Button variant="secondary" onClick={() => void load()}>
              {t('tryAgain')}
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bell"
          tone="peach"
          title={t('empty')}
          description={t('emptyBody')}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/announcements/${item.id}`}
                className="block rounded-2xl border border-border bg-surface p-4 shadow-card transition-colors hover:bg-surface-muted/40 focus-ring"
              >
                <h2 className="text-base font-semibold text-foreground">
                  {item.title}
                </h2>
                <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">
                  {item.body}
                </p>
                {item.publishedAt ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatPublished(item.publishedAt)}
                  </p>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatPublished(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
