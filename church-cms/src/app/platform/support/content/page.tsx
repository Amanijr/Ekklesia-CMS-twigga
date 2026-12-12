'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState, type FormEvent } from 'react';
import { Button, Panel, Skeleton } from '@/app/_ekklesia/ui';
import { humanizePlatformError, platformApi } from '../../platform-api';

type ContentMetadata = {
  id: string;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  publishedAt: string | null;
};

function ContentInspection() {
  const t = useTranslations('PlatformContentInspection');
  const sessionId = useSearchParams().get('sessionId');
  const [result, setResult] = useState<ContentMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function inspect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sessionId || busy) return;
    const fields = new FormData(event.currentTarget);
    const query = new URLSearchParams({
      sessionId,
      kind: String(fields.get('kind')),
      contentId: String(fields.get('contentId')).trim(),
    });
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await platformApi<ContentMetadata>(`/api/v1/platform/support/content?${query}`));
    } catch (err) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Link className="text-sm underline" href="/platform/support?tab=sessions">{t('back')}</Link>
      <Panel title={t('title')}>
        {sessionId ? (
          <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void inspect(event)}>
            <label className="text-sm">
              {t('kind')}
              <select name="kind" className="platform-input mt-1">
                <option value="pastoral">{t('pastoral')}</option>
                <option value="member_post">{t('memberPost')}</option>
              </select>
            </label>
            <label className="flex-1 text-sm">
              {t('contentId')}
              <input name="contentId" className="platform-input mt-1" required maxLength={36} />
            </label>
            <Button type="submit" disabled={busy}>{t('inspect')}</Button>
          </form>
        ) : <p className="text-sm text-muted-foreground">{t('sessionRequired')}</p>}
        {error ? <p className="platform-error" role="alert">{error}</p> : null}
        {result ? (
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <dt>{t('contentId')}</dt><dd className="break-all">{result.id}</dd>
            <dt>{t('status')}</dt><dd>{result.status ?? '—'}</dd>
            <dt>{t('created')}</dt><dd>{result.createdAt ? new Date(result.createdAt).toLocaleString() : '—'}</dd>
            <dt>{t('updated')}</dt><dd>{result.updatedAt ? new Date(result.updatedAt).toLocaleString() : '—'}</dd>
            <dt>{t('published')}</dt><dd>{result.publishedAt ? new Date(result.publishedAt).toLocaleString() : '—'}</dd>
          </dl>
        ) : null}
      </Panel>
    </div>
  );
}

export default function SupportContentPage() {
  return <Suspense fallback={<Skeleton className="h-40 rounded-card" />}><ContentInspection /></Suspense>;
}
