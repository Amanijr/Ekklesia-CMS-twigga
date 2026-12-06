'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  uploadFile,
  uploadVideoWithPoster,
} from '@/app/(admin)/_lib/media-upload';
import { QuickPostShell } from './quick-post-shell';
import {
  prepareMediaForUpload,
  titleFromCaption,
} from './prepare-media-for-upload';
import type { LocalMediaItem, QuickPostAdapter } from './types';

type PastoralMode = 'publish' | 'submit';

type UploadedMedia = {
  mediaAssetId: string;
  role: 'cover' | 'attachment' | 'video';
  aspect?: '1:1' | '4:5' | '16:9';
  altText?: string;
  sortOrder: number;
};

async function uploadMedia(items: LocalMediaItem[]): Promise<{
  coverMediaId: string;
  media: UploadedMedia[];
}> {
  const prepared = await prepareMediaForUpload(items);
  const media: UploadedMedia[] = [];
  let coverMediaId = '';
  let sortOrder = 0;

  for (const item of prepared) {
    if (item.kind === 'video') {
      const packed = await uploadVideoWithPoster(item.file);
      if (!coverMediaId) coverMediaId = packed.poster.id;
      media.push({
        mediaAssetId: packed.video.id,
        role: 'video',
        sortOrder,
      });
      sortOrder += 1;
    } else {
      const uploaded = await uploadFile(item.file);
      if (!coverMediaId) coverMediaId = uploaded.id;
      media.push({
        mediaAssetId: uploaded.id,
        role: media.length === 0 ? 'cover' : 'attachment',
        aspect: item.edit.aspect,
        altText: item.altText.trim() || undefined,
        sortOrder,
      });
      sortOrder += 1;
    }
  }

  return { coverMediaId, media };
}

function buildBody(
  caption: string,
  untitled: string,
  uploaded: Awaited<ReturnType<typeof uploadMedia>>,
  textBackgroundId?: string | null,
) {
  const title = titleFromCaption(caption, untitled);
  const hasMedia = Boolean(uploaded.coverMediaId) || uploaded.media.length > 0;
  return {
    contentType: 'ministry_publication' as const,
    title,
    body: caption.trim() || undefined,
    showInHome: true,
    showInSpiritualGrowth: true,
    reactionsEnabled: true,
    commentsEnabled: true,
    repliesEnabled: true,
    shareEnabled: true,
    audiences: [{ audienceType: 'all_members' as const }],
    coverMediaId: uploaded.coverMediaId || undefined,
    media: uploaded.media.length ? uploaded.media : undefined,
    textBackgroundId: hasMedia ? null : (textBackgroundId ?? null),
  };
}

/**
 * Staff Quick Post adapter → pastoral create / publish / submit APIs.
 */
export function PastoralQuickPost({
  canPublish = true,
}: {
  canPublish?: boolean;
}): React.ReactElement {
  const t = useTranslations('QuickPost');
  const tp = useTranslations('PastoralComposer');
  const router = useRouter();
  const mode: PastoralMode = canPublish ? 'publish' : 'submit';

  const adapter = useMemo<QuickPostAdapter>(
    () => ({
      primaryCtaLabel: mode === 'publish' ? tp('publish') : tp('submit'),
      supportsDraft: true,
      audience: {
        label: t('audienceAllMembers'),
        value: 'all_members',
      },
      onSaveDraft: async ({ caption, media, textBackgroundId }) => {
        try {
          const uploaded = await uploadMedia(media);
          await apiFetch('/api/v1/pastoral/contents', {
            method: 'POST',
            json: buildBody(
              caption,
              tp('untitled'),
              uploaded,
              textBackgroundId,
            ),
          });
          return { ok: true, message: t('draftSaved') };
        } catch (err) {
          return {
            ok: false,
            message:
              err instanceof ApiError ? err.message : t('draftFailed'),
          };
        }
      },
      onShare: async ({ caption, media, textBackgroundId }) => {
        try {
          const uploaded = await uploadMedia(media);
          const created = await apiFetch<{ id: string }>(
            '/api/v1/pastoral/contents',
            {
              method: 'POST',
              json: buildBody(
                caption,
                tp('untitled'),
                uploaded,
                textBackgroundId,
              ),
            },
          );
          if (mode === 'publish') {
            await apiFetch(`/api/v1/pastoral/contents/${created.id}/publish`, {
              method: 'POST',
              json: {},
            });
            return { ok: true, message: tp('published') };
          }
          await apiFetch(`/api/v1/pastoral/contents/${created.id}/submit`, {
            method: 'POST',
            json: {},
          });
          return { ok: true, message: tp('submitted') };
        } catch (err) {
          return {
            ok: false,
            message:
              err instanceof ApiError ? err.message : tp('publishFailed'),
          };
        }
      },
    }),
    [mode, t, tp],
  );

  return (
    <QuickPostShell
      adapter={adapter}
      title={t('staffTitle')}
      acceptVideo
      maxMedia={10}
      enableTextBackgrounds
      onClosed={() => router.push('/admin/pastoral')}
    />
  );
}
