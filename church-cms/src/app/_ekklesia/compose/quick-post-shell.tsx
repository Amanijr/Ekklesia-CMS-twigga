'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Button,
  Dialog,
  DialogFooter,
  Menu,
  MenuItem,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import {
  TEXT_POST_BACKGROUNDS,
  TEXT_POST_BACKGROUND_MAX_CHARS,
  type TextPostBackgroundId,
} from '@/modules/pastoral/text-post-backgrounds';
import { MediaEditor } from './media-editor';
import {
  DEFAULT_IMAGE_EDIT,
  type LocalMediaItem,
  type QuickPostAdapter,
  type QuickPostStage,
} from './types';

const MAX_IMAGES = 10;

type Props = {
  adapter: QuickPostAdapter;
  title?: string;
  maxMedia?: number;
  acceptVideo?: boolean;
  onClosed?: () => void;
  /** Compact embed (member Home) vs full-page (staff Quick Post). */
  variant?: 'page' | 'embedded';
  /** WhatsApp-style solid backgrounds for caption-only church posts. */
  enableTextBackgrounds?: boolean;
  /** When true (e.g. inside a Dialog), skip the shell title/close chrome. */
  hideChrome?: boolean;
};

function newLocalId(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Meta-simple Quick Post: Pick → Edit → Caption, with Discard / Save draft exit.
 */
export function QuickPostShell({
  adapter,
  title,
  maxMedia = MAX_IMAGES,
  acceptVideo = false,
  onClosed,
  variant = 'page',
  enableTextBackgrounds = false,
  hideChrome = false,
}: Props): React.ReactElement {
  const t = useTranslations('QuickPost');
  const { push } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<QuickPostStage>('pick');
  const [items, setItems] = useState<LocalMediaItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [caption, setCaption] = useState('');
  const [textBackgroundId, setTextBackgroundId] =
    useState<TextPostBackgroundId | null>(null);
  const [busy, setBusy] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const titleId = useId();

  const textOnly = items.length === 0;
  const textBgEnabled = enableTextBackgrounds && textOnly;
  const activeBg =
    textBgEnabled && textBackgroundId
      ? TEXT_POST_BACKGROUNDS.find((b) => b.id === textBackgroundId) ?? null
      : null;
  const captionMax = activeBg ? TEXT_POST_BACKGROUND_MAX_CHARS : 4000;

  const dirty =
    items.length > 0 || caption.trim().length > 0 || Boolean(textBackgroundId);

  useEffect(() => {
    return () => {
      for (const item of items) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
    // Only revoke on unmount for the latest items snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestClose = () => {
    if (!dirty) {
      onClosed?.();
      return;
    }
    setExitOpen(true);
  };

  const discard = () => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
    setCaption('');
    setTextBackgroundId(null);
    setStage('pick');
    setExitOpen(false);
    onClosed?.();
  };

  const pickFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const remaining = maxMedia - items.length;
    const picked = Array.from(list).slice(0, remaining);
    const next: LocalMediaItem[] = [];
    for (const file of picked) {
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      if (!isImage && !(acceptVideo && isVideo)) continue;
      next.push({
        localId: newLocalId(),
        file,
        previewUrl: URL.createObjectURL(file),
        kind: isVideo ? 'video' : 'image',
        edit: { ...DEFAULT_IMAGE_EDIT, adjustments: { ...DEFAULT_IMAGE_EDIT.adjustments } },
        altText: '',
      });
    }
    if (!next.length) return;
    setTextBackgroundId(null);
    setItems((prev) => [...prev, ...next]);
    setActiveIndex(items.length);
    setStage('edit');
  };

  const sharePayload = () => ({
    caption,
    media: items,
    textBackgroundId:
      textBgEnabled && textBackgroundId && caption.trim().length > 0
        ? textBackgroundId
        : null,
  });

  const runShare = async () => {
    if (!items.length && !caption.trim()) return;
    setBusy(true);
    try {
      const result = await adapter.onShare(sharePayload());
      if (result.ok) {
        push({
          tone: 'success',
          message: result.message ?? t('shared'),
        });
        for (const item of items) {
          URL.revokeObjectURL(item.previewUrl);
        }
        setItems([]);
        setCaption('');
        setTextBackgroundId(null);
        setStage('pick');
        onClosed?.();
      } else {
        push({
          tone: 'danger',
          message: result.message ?? t('shareFailed'),
        });
      }
    } catch {
      push({ tone: 'danger', message: t('shareFailed') });
    } finally {
      setBusy(false);
    }
  };

  const runSaveDraft = async () => {
    if (!adapter.onSaveDraft) return;
    setBusy(true);
    try {
      const result = await adapter.onSaveDraft(sharePayload());
      if (result.ok) {
        push({
          tone: 'success',
          message: result.message ?? t('draftSaved'),
        });
        for (const item of items) {
          URL.revokeObjectURL(item.previewUrl);
        }
        setItems([]);
        setCaption('');
        setTextBackgroundId(null);
        setStage('pick');
        setExitOpen(false);
        onClosed?.();
      } else {
        push({
          tone: 'danger',
          message: result.message ?? t('draftFailed'),
        });
      }
    } catch {
      push({ tone: 'danger', message: t('draftFailed') });
    } finally {
      setBusy(false);
    }
  };

  const shellClass = hideChrome
    ? 'flex w-full flex-col gap-3'
    : variant === 'page'
      ? 'mx-auto flex min-h-[70vh] w-full max-w-lg flex-col gap-4 px-4 pb-28 pt-4'
      : 'flex w-full flex-col gap-3 rounded-2xl border border-border/70 bg-surface/80 p-4';

  return (
    <section className={shellClass} aria-labelledby={titleId}>
      {hideChrome ? (
        <p id={titleId} className="sr-only">
          {title ?? t('title')}
        </p>
      ) : (
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate text-lg font-semibold text-foreground"
            >
              {title ?? t('title')}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t(`stage.${stage}`)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {adapter.overflowItems?.length ? (
              <Menu
                trigger={
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    iconLeft="more-horizontal"
                    aria-label={t('moreOptions')}
                  />
                }
              >
                {adapter.overflowItems.map((item) => (
                  <MenuItem key={item.id} onClick={item.onClick}>
                    {item.label}
                  </MenuItem>
                ))}
              </Menu>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              iconLeft="close"
              aria-label={t('close')}
              onClick={requestClose}
            />
          </div>
        </header>
      )}

      <div className="flex items-center gap-2">
        <span className="rounded-full bg-brand-gold-tint px-3 py-1 text-xs font-medium text-foreground">
          {adapter.audience.label}
        </span>
        {hideChrome ? (
          <span className="text-xs text-muted-foreground">
            {t(`stage.${stage}`)}
          </span>
        ) : null}
      </div>

      {stage === 'pick' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-12 text-center">
          <p className="max-w-xs text-sm text-muted-foreground">
            {t('pickHint')}
          </p>
          <Button
            type="button"
            variant="gold"
            iconLeft="image"
            onClick={() => fileInputRef.current?.click()}
          >
            {t('pickMedia')}
          </Button>
          <button
            type="button"
            className="text-sm text-muted-foreground underline-offset-2 hover:underline focus-ring rounded-sm"
            onClick={() => {
              if (enableTextBackgrounds && !textBackgroundId) {
                setTextBackgroundId(TEXT_POST_BACKGROUNDS[0]!.id);
              }
              setStage('caption');
            }}
          >
            {t('captionOnly')}
          </button>
        </div>
      ) : null}

      {stage === 'edit' ? (
        <MediaEditor
          items={items}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onChangeEdit={(localId, edit) => {
            setItems((prev) =>
              prev.map((m) => (m.localId === localId ? { ...m, edit } : m)),
            );
          }}
        />
      ) : null}

      {stage === 'caption' ? (
        <div className="flex flex-col gap-3">
          {items.length ? (
            <div className="flex gap-2 overflow-x-auto">
              {items.map((m) => (
                <div
                  key={m.localId}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.previewUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
              {items.length < maxMedia ? (
                <button
                  type="button"
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground focus-ring"
                  onClick={() => fileInputRef.current?.click()}
                >
                  +
                </button>
              ) : null}
            </div>
          ) : null}
          {textBgEnabled ? (
            <div className="flex flex-col gap-2">
              <div
                className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-xl px-6 text-center shadow-sm"
                style={{
                  backgroundColor: activeBg?.color ?? '#F7F3EA',
                  color: activeBg?.ink ?? '#1B2A24',
                }}
              >
                <p className="line-clamp-8 whitespace-pre-wrap text-lg font-medium leading-snug">
                  {caption.trim() || t('captionPlaceholder')}
                </p>
              </div>
              <p className="text-xs font-medium text-muted-foreground">
                {t('background')}
              </p>
              <div
                className="flex flex-wrap gap-2"
                role="listbox"
                aria-label={t('background')}
              >
                {TEXT_POST_BACKGROUNDS.map((bg) => {
                  const selected = textBackgroundId === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-label={bg.id}
                      className={[
                        'h-9 w-9 rounded-full border-2 focus-ring',
                        selected
                          ? 'border-foreground ring-2 ring-[color:var(--brand-gold)] ring-offset-2 ring-offset-surface'
                          : 'border-border/60',
                      ].join(' ')}
                      style={{ backgroundColor: bg.color }}
                      onClick={() => {
                        setTextBackgroundId(bg.id);
                        setCaption((prev) =>
                          prev.slice(0, TEXT_POST_BACKGROUND_MAX_CHARS),
                        );
                      }}
                    />
                  );
                })}
                {textBackgroundId ? (
                  <button
                    type="button"
                    className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground focus-ring"
                    onClick={() => setTextBackgroundId(null)}
                  >
                    {t('backgroundNone')}
                  </button>
                ) : null}
              </div>
              {activeBg ? (
                <p className="text-xs text-muted-foreground">
                  {t('backgroundCharHint', {
                    used: caption.length,
                    max: TEXT_POST_BACKGROUND_MAX_CHARS,
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
          <Textarea
            value={caption}
            onChange={(e) =>
              setCaption(e.target.value.slice(0, captionMax))
            }
            rows={activeBg ? 3 : 5}
            placeholder={t('captionPlaceholder')}
            maxLength={captionMax}
          />
        </div>
      ) : null}

      <input
        ref={fileInputRef}
        type="file"
        accept={
          acceptVideo
            ? 'image/*,video/*'
            : 'image/jpeg,image/png,image/webp,image/gif'
        }
        multiple
        className="sr-only"
        onChange={(e) => {
          void pickFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <footer
        className={
          variant === 'page'
            ? 'fixed inset-x-0 bottom-0 z-20 border-t border-border/70 bg-background/95 px-4 py-3 backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none'
            : 'mt-1 border-t border-border/50 pt-3'
        }
      >
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2">
          <div className="flex gap-2">
            {stage !== 'pick' ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setStage(stage === 'caption' ? (items.length ? 'edit' : 'pick') : 'pick')
                }
              >
                {t('back')}
              </Button>
            ) : null}
            {adapter.supportsDraft && stage === 'caption' ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy || !dirty}
                loading={busy}
                onClick={() => void runSaveDraft()}
              >
                {t('saveDraft')}
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            {stage === 'pick' && items.length ? (
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={() => setStage('edit')}
              >
                {t('next')}
              </Button>
            ) : null}
            {stage === 'edit' ? (
              <Button
                type="button"
                variant="gold"
                size="sm"
                onClick={() => setStage('caption')}
              >
                {t('next')}
              </Button>
            ) : null}
            {stage === 'caption' ? (
              <Button
                type="button"
                variant="gold"
                size="sm"
                disabled={busy || (!caption.trim() && !items.length)}
                loading={busy}
                onClick={() => void runShare()}
              >
                {adapter.primaryCtaLabel}
              </Button>
            ) : null}
          </div>
        </div>
      </footer>

      <Dialog
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title={t('leaveTitle')}
        description={
          adapter.supportsDraft ? t('leaveBody') : t('leaveBodyMember')
        }
        size="sm"
        footer={
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setExitOpen(false)}
            >
              {t('keepEditing')}
            </Button>
            {adapter.supportsDraft ? (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                loading={busy}
                onClick={() => void runSaveDraft()}
              >
                {t('saveDraft')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={discard}
            >
              {t('discard')}
            </Button>
          </DialogFooter>
        }
      >
        {adapter.supportsDraft ? (
          <p className="text-sm text-muted-foreground">{t('leaveHint')}</p>
        ) : null}
      </Dialog>
    </section>
  );
}
