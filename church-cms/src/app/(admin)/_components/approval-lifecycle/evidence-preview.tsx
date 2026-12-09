'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import { buttonClassName, cn } from '@/app/_ekklesia/ui';

interface MediaMeta {
  id: string;
  contentType: string;
  sizeBytes: number;
  kind?: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface EvidencePreviewProps {
  mediaId: string | null | undefined;
  title?: string;
  showMissingCallout?: boolean;
  compact?: boolean;
  className?: string;
}

export function EvidencePreview({
  mediaId,
  title,
  showMissingCallout = true,
  compact = false,
  className,
}: EvidencePreviewProps): React.ReactElement | null {
  const tl = useTranslations('ApprovalLifecycle');
  const [meta, setMeta] = useState<MediaMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!mediaId) {
        if (!cancelled) {
          setMeta(null);
          setFailed(false);
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      setFailed(false);
      try {
        const res = await apiFetch<MediaMeta>(`/api/v1/media/${mediaId}`);
        if (!cancelled) setMeta(res);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mediaId]);

  if (!mediaId) {
    if (!showMissingCallout) return null;
    return (
      <div
        className={cn(
          'flex items-start gap-2.5 rounded-lg border border-amber-300/60 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900',
          className,
        )}
      >
        <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0 text-amber-700" />
        <span>{tl('evidenceMissingCallout')}</span>
      </div>
    );
  }

  const contentUrl = `/api/v1/media/${mediaId}/content`;
  const isImage = meta?.contentType.startsWith('image/') ?? false;
  const isPdf = meta?.contentType === 'application/pdf';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-surface-muted/40',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground">
          <Icon
            name={isImage ? 'image' : 'file'}
            size={15}
            className="shrink-0 text-muted-foreground"
          />
          <span className="truncate">{title ?? tl('evidenceTitle')}</span>
          {meta ? (
            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
              {meta.contentType.split('/')[1]?.toUpperCase() ?? 'FILE'}
              {meta.sizeBytes ? ` · ${formatBytes(meta.sizeBytes)}` : ''}
            </span>
          ) : null}
        </div>
        <a
          href={contentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            buttonClassName({ variant: 'ghost', size: 'sm' }),
            'h-7 gap-1 px-2 text-xs',
          )}
        >
          <span>{isPdf ? tl('downloadPdf') : tl('openFullDocument')}</span>
          <Icon name="external-link" size={13} />
        </a>
      </div>

      {loading ? (
        <div className="px-4 py-6 text-center text-xs text-muted-foreground">
          {tl('loadingPreview')}
        </div>
      ) : failed ? (
        <div className="px-4 py-4 text-center text-xs text-muted-foreground">
          {tl('previewUnavailable')}
        </div>
      ) : isImage ? (
        <a
          href={contentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block bg-surface-muted/60 p-2"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- authenticated media endpoint stream */}
          <img
            src={contentUrl}
            alt={title ?? tl('evidenceTitle')}
            className={cn(
              'mx-auto rounded object-contain',
              compact ? 'max-h-40' : 'max-h-72',
            )}
          />
        </a>
      ) : isPdf && !compact ? (
        <iframe
          title={title ?? tl('evidenceTitle')}
          src={`${contentUrl}#toolbar=0`}
          className="h-64 w-full border-0 bg-white"
        />
      ) : null}
    </div>
  );
}
