'use client';

import { useRef, useState, type DragEvent } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import { Badge, Button, cn, Spinner, useToast } from '@/app/_ekklesia/ui';
import { errorMessage } from '../../_lib/errors';
import { EvidencePreview } from './evidence-preview';

export interface EvidenceDropzoneProps {
  value: string | null;
  onChange: (mediaId: string | null) => void;
  label?: string;
  hint?: string;
  required?: boolean;
  kind?: string;
  accept?: string;
  compact?: boolean;
}

const DEFAULT_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,application/pdf';

export function EvidenceDropzone({
  value,
  onChange,
  label,
  hint,
  required = false,
  kind = 'finance_attachment',
  accept = DEFAULT_ACCEPT,
  compact = false,
}: EvidenceDropzoneProps): React.ReactElement {
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { push } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const uploadFile = async (file: File): Promise<void> => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const created = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
        method: 'POST',
        body: form,
      });
      onChange(created.id);
      push({ tone: 'success', message: tl('uploadSuccess') });
    } catch (err) {
      push({
        tone: 'danger',
        title: tl('uploadFailed'),
        message: errorMessage(err, tc('pleaseTryAgain')),
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !uploading) void uploadFile(file);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">
          {label ?? tl('evidenceTitle')}
        </span>
        {value ? (
          <Badge tone="success">{tl('evidenceAttached')}</Badge>
        ) : required ? (
          <Badge tone="danger">{tl('evidenceRequired')}</Badge>
        ) : (
          <Badge tone="gold">{tl('evidenceRecommended')}</Badge>
        )}
      </div>

      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadFile(file);
        }}
      />

      {value ? (
        <div className="flex flex-col gap-2">
          <EvidencePreview
            mediaId={value}
            compact={compact}
            showMissingCallout={false}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              <Icon name="upload" size={14} />
              {uploading ? tl('uploadingDocument') : tl('replaceDocument')}
            </Button>
            {!required ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={uploading}
                onClick={() => onChange(null)}
              >
                <Icon name="trash" size={14} />
                {tl('removeDocument')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center transition-colors',
            dragOver
              ? 'border-brand-gold bg-brand-gold-tint/60'
              : 'border-border bg-surface-muted/30 hover:bg-surface-muted/60',
          )}
        >
          {uploading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner size="sm" />
              <span>{tl('uploadingDocument')}</span>
            </div>
          ) : (
            <>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-gold-tint text-foreground">
                <Icon name="paperclip" size={17} />
              </div>
              <p className="text-xs font-medium text-foreground">
                {tl('dropzonePrompt')}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {tl('dropzoneFormats')}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-1"
                onClick={() => inputRef.current?.click()}
              >
                <Icon name="upload" size={14} />
                {tl('chooseDocument')}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
