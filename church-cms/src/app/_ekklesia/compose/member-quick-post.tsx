'use client';

import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import { QuickPostShell } from './quick-post-shell';
import { prepareMediaForUpload } from './prepare-media-for-upload';
import type { LocalMediaItem, QuickPostAdapter } from './types';

type EligibilityResponse = {
  settings: {
    enabled: boolean;
    audience: 'my_ministries' | 'church';
    dailyLimit: number;
  };
  eligibility:
    | { ok: true }
    | { ok: false; code: string; message: string };
  postsCreatedToday: number;
};

async function uploadMemberMedia(
  items: LocalMediaItem[],
): Promise<Array<{ mediaAssetId: string; altText?: string; sortOrder: number }>> {
  const prepared = await prepareMediaForUpload(items);
  const out: Array<{
    mediaAssetId: string;
    altText?: string;
    sortOrder: number;
  }> = [];
  let i = 0;
  for (const item of prepared) {
    if (item.kind !== 'image') continue;
    const form = new FormData();
    form.append('file', item.file);
    form.append('kind', 'member_post_image');
    const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
      method: 'POST',
      body: form,
    });
    out.push({
      mediaAssetId: uploaded.id,
      altText: item.altText.trim() || undefined,
      sortOrder: i,
    });
    i += 1;
  }
  return out;
}

/**
 * Member Quick Post — same chrome as staff; submits for review (no drafts).
 */
export function MemberQuickPost({
  onSubmitted,
  onClosed,
}: {
  onSubmitted?: () => void;
  onClosed?: () => void;
}): React.ReactElement | null {
  const t = useTranslations('QuickPost');
  const tm = useTranslations('MemberPosts');
  const [gate, setGate] = useState<EligibilityResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<EligibilityResponse>(
        '/api/v1/member/posts/eligibility',
      );
      setGate(res);
    } catch {
      setGate(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useLoadEffect(load);

  const adapter = useMemo<QuickPostAdapter>(() => {
    const audienceLabel =
      gate?.settings.audience === 'church'
        ? tm('audienceChurch')
        : tm('audienceMinistries');
    return {
      primaryCtaLabel: tm('submit'),
      supportsDraft: false,
      audience: {
        label: audienceLabel,
        value: gate?.settings.audience ?? 'church',
      },
      onShare: async ({ caption, media }) => {
        const trimmed = caption.trim();
        if (!trimmed) {
          return { ok: false, message: t('captionRequired') };
        }
        try {
          const uploaded = await uploadMemberMedia(media);
          await apiFetch('/api/v1/member/posts', {
            method: 'POST',
            json: {
              body: trimmed,
              media: uploaded,
            },
          });
          onSubmitted?.();
          void load();
          return { ok: true, message: tm('submitted') };
        } catch (err) {
          return {
            ok: false,
            message:
              err instanceof ApiError ? err.message : tm('submitFailed'),
          };
        }
      },
    };
  }, [gate?.settings.audience, load, onSubmitted, t, tm]);

  if (loading || !gate?.settings.enabled) return null;

  if (!gate.eligibility.ok) {
    return (
      <section className="rounded-2xl border border-border/70 px-4 py-3 text-sm text-muted-foreground">
        {gate.eligibility.message}
      </section>
    );
  }

  return (
    <QuickPostShell
      adapter={adapter}
      title={tm('composerTitle')}
      maxMedia={4}
      acceptVideo={false}
      variant="embedded"
      hideChrome={Boolean(onClosed)}
      onClosed={onClosed}
    />
  );
}
