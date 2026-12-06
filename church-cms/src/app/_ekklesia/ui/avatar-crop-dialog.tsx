'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import {
  applyImageEdits,
  DEFAULT_IMAGE_EDIT,
  type ImageEditState,
} from '@/app/_ekklesia/compose';
import { Button } from './button';
import { Dialog, DialogFooter } from './dialog';

type Props = {
  open: boolean;
  /** Source image to crop. Dialog is a no-op when null. */
  file: File | null;
  title?: string;
  onClose: () => void;
  /** Called with a square cropped image ready for upload. */
  onApply: (file: File) => void;
};

function nextRotation(
  current: ImageEditState['rotation'],
): ImageEditState['rotation'] {
  return ((current + 90) % 360) as ImageEditState['rotation'];
}

/**
 * Square avatar crop sheet — pan + rotate, then export via `applyImageEdits`.
 */
export function AvatarCropDialog({
  open,
  file,
  title,
  onClose,
  onApply,
}: Props): React.ReactElement | null {
  const t = useTranslations('AvatarCrop');
  const [edit, setEdit] = useState<ImageEditState>({
    ...DEFAULT_IMAGE_EDIT,
    aspect: '1:1',
    cropX: 0.5,
    cropY: 0.5,
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setEdit({
      ...DEFAULT_IMAGE_EDIT,
      aspect: '1:1',
      cropX: 0.5,
      cropY: 0.5,
    });
    return () => URL.revokeObjectURL(url);
  }, [open, file]);

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: edit.cropX,
        originY: edit.cropY,
      };
    },
    [edit.cropX, edit.cropY],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      // Dragging the image left moves the crop window right (origin increases).
      const nextX = Math.min(1, Math.max(0, drag.originX - dx / 180));
      const nextY = Math.min(1, Math.max(0, drag.originY - dy / 180));
      setEdit((prev) => ({ ...prev, cropX: nextX, cropY: nextY }));
    },
    [],
  );

  const onPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  }, []);

  const handleApply = async (): Promise<void> => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const cropped = await applyImageEdits(file, edit);
      onApply(cropped);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  if (!open || !file) return null;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title ?? t('title')}
      description={t('hint')}
      size="sm"
      footer={
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={onClose}
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            variant="gold"
            loading={busy}
            onClick={() => void handleApply()}
          >
            {t('apply')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <div
          role="presentation"
          className="relative h-56 w-56 touch-none overflow-hidden rounded-full bg-surface-muted shadow-inner ring-2 ring-[color:var(--brand-gold-soft)]"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt=""
              draggable={false}
              className="h-full w-full select-none object-cover"
              style={{
                objectPosition: `${edit.cropX * 100}% ${edit.cropY * 100}%`,
                transform: `rotate(${edit.rotation}deg)`,
              }}
            />
          ) : null}
        </div>

        <p className="text-center text-xs text-muted-foreground">{t('dragHint')}</p>

        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              setEdit((prev) => ({
                ...prev,
                rotation: nextRotation(prev.rotation),
              }))
            }
          >
            {t('rotate')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              setEdit((prev) => ({ ...prev, cropX: 0.5, cropY: 0.5 }))
            }
          >
            {t('recenter')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Fetch an image URL (same-origin media) into a File for cropping. */
export async function imageUrlToFile(
  url: string,
  filename = 'photo.jpg',
): Promise<File> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    throw new Error(`Could not load image (${res.status})`);
  }
  const blob = await res.blob();
  const type = blob.type || 'image/jpeg';
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
  const base = filename.replace(/\.[^.]+$/, '');
  return new File([blob], `${base}.${ext}`, { type });
}
