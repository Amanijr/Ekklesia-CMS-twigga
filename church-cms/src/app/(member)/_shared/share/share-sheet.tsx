'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, Dialog, Skeleton, useToast } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';

type ShareContext = {
  shareEnabled: boolean;
  churchName: string;
  shareUrl: string;
  whatsappText: string;
};

type ShareChannel = 'copy_link' | 'whatsapp' | 'native';

export function ShareSheet({
  open,
  onClose,
  contentId,
}: {
  open: boolean;
  onClose: () => void;
  contentId: string;
}): React.ReactElement | null {
  const t = useTranslations('ShareSheet');
  const { push } = useToast();
  const [ctx, setCtx] = useState<ShareContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<ShareChannel | null>(null);
  const canNative =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      try {
        const data = await apiFetch<ShareContext>(
          `/api/v1/member/pastoral/contents/${contentId}/share-context`,
        );
        if (!cancelled) setCtx(data);
      } catch (err) {
        if (cancelled) return;
        setCtx(null);
        push({
          tone: 'danger',
          message:
            err instanceof ApiError ? err.message : t('loadFailed'),
        });
        onClose();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // intentionally omit onClose — stable enough for this sheet lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose identity varies
  }, [open, contentId, push, t]);

  const record = async (channel: ShareChannel): Promise<void> => {
    await apiFetch(`/api/v1/member/pastoral/contents/${contentId}/share-events`, {
      method: 'POST',
      json: { channel },
    });
  };

  const onCopy = async (): Promise<void> => {
    if (!ctx?.shareUrl) return;
    setBusy('copy_link');
    try {
      await navigator.clipboard.writeText(ctx.shareUrl);
      await record('copy_link');
      push({ tone: 'success', message: t('copied') });
      onClose();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('shareFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  const onWhatsApp = async (): Promise<void> => {
    if (!ctx) return;
    setBusy('whatsapp');
    try {
      const href = `https://wa.me/?text=${encodeURIComponent(ctx.whatsappText)}`;
      const popup = window.open(href, '_blank', 'noopener,noreferrer');
      if (!popup) {
        push({ tone: 'danger', message: t('shareFailed') });
        return;
      }
      await record('whatsapp');
      onClose();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('shareFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  const onNative = async (): Promise<void> => {
    if (!ctx || !canNative) return;
    setBusy('native');
    try {
      await navigator.share({
        title: ctx.churchName,
        text: ctx.whatsappText,
        url: ctx.shareUrl,
      });
      await record('native');
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('shareFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onClose={onClose} title={t('title')} sheetOnMobile>
      {loading || !ctx ? (
        <div className="flex flex-col gap-2 py-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : !ctx.shareEnabled ? (
        <p className="text-sm text-muted-foreground">{t('disabled')}</p>
      ) : (
        <div className="flex flex-col gap-2 py-1">
          <p className="text-sm text-muted-foreground">{t('lede')}</p>
          <Button
            type="button"
            variant="secondary"
            className="justify-start gap-2"
            disabled={busy !== null}
            onClick={() => void onCopy()}
          >
            <Icon name="share" size={16} />
            {busy === 'copy_link' ? t('working') : t('copyLink')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="justify-start gap-2"
            disabled={busy !== null}
            onClick={() => void onWhatsApp()}
          >
            <Icon name="phone" size={16} />
            {busy === 'whatsapp' ? t('working') : t('whatsapp')}
          </Button>
          {canNative ? (
            <Button
              type="button"
              variant="secondary"
              className="justify-start gap-2"
              disabled={busy !== null}
              onClick={() => void onNative()}
            >
              <Icon name="share" size={16} />
              {busy === 'native' ? t('working') : t('more')}
            </Button>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
