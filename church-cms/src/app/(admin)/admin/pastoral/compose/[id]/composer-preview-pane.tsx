'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, Skeleton, useToast } from '@/app/_ekklesia/ui';
import {
  NotificationRowView,
  PostCardView,
  ReaderBodyView,
  SpiritualGrowthTileView,
  type SurfacePost,
} from '@/app/_ekklesia/member-surfaces';

type PreviewTab = 'home' | 'reader' | 'growth' | 'notification';
type Device = 'phone' | 'tablet';

export function ComposerPreviewPane({
  contentId,
  revision = 0,
}: {
  contentId: string | null;
  /** Bump after autosave so the phone frame reloads draft DTO. */
  revision?: number;
}): React.ReactElement {
  const t = useTranslations('PastoralComposer');
  const { push } = useToast();
  const [tab, setTab] = useState<PreviewTab>('home');
  const [locale, setLocale] = useState<'en' | 'sw'>('en');
  const [device, setDevice] = useState<Device>('phone');
  const [dto, setDto] = useState<SurfacePost | null>(null);
  const [loading, setLoading] = useState(false);
  const [links, setLinks] = useState<
    Array<{ id: string; expiresAt: string; active: boolean }>
  >([]);
  const [copyBusy, setCopyBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!contentId) {
        await Promise.resolve();
        if (cancelled) return;
        setDto(null);
        setLinks([]);
        setLoading(false);
        return;
      }
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      try {
        const [row, linkRes] = await Promise.all([
          apiFetch<SurfacePost>(
            `/api/v1/pastoral/contents/${contentId}/preview-dto?locale=${locale}`,
          ),
          apiFetch<{
            data: Array<{ id: string; expiresAt: string; active: boolean }>;
          }>(`/api/v1/pastoral/contents/${contentId}/preview-links`).catch(
            () => ({ data: [] }),
          ),
        ]);
        if (cancelled) return;
        setDto(row);
        setLinks((linkRes.data ?? []).filter((l) => l.active));
      } catch {
        if (cancelled) return;
        setDto(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [contentId, locale, revision]);

  const createPhoneLink = async () => {
    if (!contentId) return;
    setCopyBusy(true);
    try {
      const link = await apiFetch<{ url: string; expiresAt: string; id: string }>(
        `/api/v1/pastoral/contents/${contentId}/preview-links`,
        { method: 'POST' },
      );
      const absolute = `${window.location.origin}${link.url}`;
      await navigator.clipboard.writeText(absolute);
      push({ tone: 'success', message: t('previewLinkCopied') });
      const linkRes = await apiFetch<{
        data: Array<{ id: string; expiresAt: string; active: boolean }>;
      }>(`/api/v1/pastoral/contents/${contentId}/preview-links`);
      setLinks((linkRes.data ?? []).filter((l) => l.active));
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : t('previewLinkFailed'),
      });
    } finally {
      setCopyBusy(false);
    }
  };

  const revokeLink = async (linkId: string) => {
    try {
      await apiFetch(`/api/v1/pastoral/preview-links/${linkId}`, {
        method: 'DELETE',
      });
      push({ tone: 'success', message: t('previewLinkRevoked') });
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : t('previewLinkFailed'),
      });
    }
  };

  const frameW = device === 'phone' ? 390 : 768;
  const frameH = device === 'phone' ? 844 : 1024;
  const scale = device === 'phone' ? 0.42 : 0.28;

  return (
    <aside className="hidden flex-col gap-3 rounded-2xl border border-border/70 bg-surface-muted/40 p-4 lg:flex">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('previewTitle')}
        </p>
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
      </div>

      <div className="flex flex-wrap gap-1">
        {(
          [
            ['home', 'previewTabHome'],
            ['reader', 'previewTabReader'],
            ['growth', 'previewTabGrowth'],
            ['notification', 'previewTabNotification'],
          ] as const
        ).map(([id, key]) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={tab === id ? 'primary' : 'secondary'}
            onClick={() => setTab(id)}
          >
            {t(key)}
          </Button>
        ))}
      </div>

      <div className="flex gap-1">
        <Button
          type="button"
          size="sm"
          variant={device === 'phone' ? 'primary' : 'secondary'}
          onClick={() => setDevice('phone')}
        >
          {t('previewPhone')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={device === 'tablet' ? 'primary' : 'secondary'}
          onClick={() => setDevice('tablet')}
        >
          {t('previewTablet')}
        </Button>
      </div>

      <div className="flex justify-center overflow-hidden py-2">
        <div
          className="relative overflow-hidden rounded-[2rem] border-[6px] border-[color:var(--brand-ink)] bg-surface shadow-lg"
          style={{
            width: frameW * scale,
            height: frameH * scale,
          }}
        >
          <div
            className="origin-top-left overflow-y-auto"
            style={{
              width: frameW,
              height: frameH,
              transform: `scale(${scale})`,
            }}
          >
            {!contentId ? (
              <p className="p-4 text-sm text-muted-foreground">
                {t('previewSaveFirst')}
              </p>
            ) : loading ? (
              <div className="flex flex-col gap-3 p-4">
                <Skeleton size="block" className="h-40 w-full rounded-2xl" />
                <Skeleton size="block" className="h-24 w-full rounded-2xl" />
              </div>
            ) : !dto ? (
              <p className="p-4 text-sm text-muted-foreground">
                {t('previewEmpty')}
              </p>
            ) : tab === 'home' ? (
              <div className="p-3">
                <PostCardView item={dto} interactive={false} />
              </div>
            ) : tab === 'reader' ? (
              <ReaderBodyView item={dto} interactive={false} />
            ) : tab === 'growth' ? (
              <div className="p-3">
                <SpiritualGrowthTileView
                  interactive={false}
                  item={{
                    id: dto.sourceId,
                    contentType: dto.contentType,
                    title: dto.title,
                    summary: dto.summary,
                    bodyPreview: dto.bodyPreview,
                    verseText: dto.verseText ?? null,
                    authorLabel: dto.authorLabel,
                    speakerName: dto.speakerName ?? null,
                    publishedAt: dto.publishedAt,
                    coverUrl: dto.coverUrl,
                    href: dto.href,
                  }}
                />
              </div>
            ) : (
              <div className="p-3">
                <NotificationRowView
                  interactive={false}
                  item={{
                    id: dto.sourceId,
                    title: dto.title,
                    summary: dto.summary,
                    href: dto.href,
                    publishedAt: dto.publishedAt,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={copyBusy}
          disabled={!contentId}
          onClick={() => void createPhoneLink()}
        >
          {t('previewOnPhone')}
        </Button>
        {links.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {links.map((l) => (
              <li
                key={l.id}
                className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
              >
                <span className="truncate">
                  {t('previewLinkExpires', {
                    at: new Date(l.expiresAt).toLocaleString(),
                  })}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void revokeLink(l.id)}
                >
                  {t('previewRevoke')}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </aside>
  );
}
