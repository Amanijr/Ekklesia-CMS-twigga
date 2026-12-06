'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, EmptyState, Skeleton } from '@/app/_ekklesia/ui';
import { ReaderBodyView, type SurfacePost } from '@/app/_ekklesia/member-surfaces';

/**
 * Staff-only phone preview. Requires signed-in pastoral staff of the same church.
 */
export function PastoralPreviewClient({
  token,
}: {
  token: string;
}): React.ReactElement {
  const t = useTranslations('PastoralComposer');
  const [locale, setLocale] = useState<'en' | 'sw'>('en');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [content, setContent] = useState<SurfacePost | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch<{
          content: SurfacePost;
          expiresAt: string;
        }>(`/api/v1/pastoral/preview/${encodeURIComponent(token)}?locale=${locale}`);
        if (cancelled) return;
        setContent(res.content);
        setExpiresAt(res.expiresAt);
      } catch (err) {
        if (cancelled) return;
        setContent(null);
        setError(
          err instanceof ApiError ? err.message : t('previewTokenInvalid'),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, locale, t]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-[color:var(--background)]">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('previewStaffOnly')}
          </p>
          {expiresAt ? (
            <p className="text-xs text-muted-foreground">
              {t('previewLinkExpires', {
                at: new Date(expiresAt).toLocaleString(),
              })}
            </p>
          ) : null}
        </div>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant={locale === 'en' ? 'primary' : 'secondary'}
            onClick={() => setLocale('en')}
          >
            EN
          </Button>
          <Button
            type="button"
            size="sm"
            variant={locale === 'sw' ? 'primary' : 'secondary'}
            onClick={() => setLocale('sw')}
          >
            SW
          </Button>
        </div>
      </header>

      {loading ? (
        <div className="flex flex-col gap-3 p-4">
          <Skeleton size="block" className="h-10 w-2/3" />
          <Skeleton size="block" className="aspect-[4/5] w-full" />
          <Skeleton size="block" className="h-32 w-full" />
        </div>
      ) : error || !content ? (
        <div className="p-4">
          <EmptyState
            icon="alert"
            tone="peach"
            title={t('previewTokenInvalid')}
            description={error ?? undefined}
          />
        </div>
      ) : (
        <ReaderBodyView item={content} />
      )}
    </main>
  );
}
