'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { EmptyState, Skeleton } from '@/app/_ekklesia/ui';

/**
 * /p/[contentId] gate: signed-out → sign-in return; outside audience → unavailable;
 * else redirect to the member reader.
 */
export function ShareLinkClient({
  contentId,
}: {
  contentId: string;
}): React.ReactElement {
  const t = useTranslations('ShareSheet');
  const router = useRouter();
  const [error, setError] = useState<'unavailable' | 'generic' | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const result = await apiFetch<{
          status: 'ok' | 'unavailable' | 'not_found';
          readerHref?: string;
        }>(`/api/v1/member/pastoral/contents/${contentId}/share-link`);
        if (cancelled) return;
        if (result.status === 'ok' && result.readerHref) {
          router.replace(result.readerHref);
          return;
        }
        setError('unavailable');
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          const redirect = encodeURIComponent(`/p/${contentId}`);
          router.replace(`/sign-in?redirect=${redirect}`);
          return;
        }
        setError(
          err instanceof ApiError && err.status === 404
            ? 'unavailable'
            : 'generic',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contentId, router]);

  if (error === 'unavailable') {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg items-center px-4">
        <EmptyState
          title={t('unavailableTitle')}
          description={t('unavailableBody')}
        />
      </main>
    );
  }

  if (error === 'generic') {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg items-center px-4">
        <EmptyState title={t('loadFailed')} description={t('tryAgain')} />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3 px-4 py-10">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-24 w-full" />
      <p className="text-sm text-muted-foreground">{t('opening')}</p>
    </main>
  );
}
