'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Field, Input, Textarea, useToast } from '@/app/_ekklesia/ui';
import { ApiError } from '@/app/_ekklesia/session';
import { uploadFile } from '@/app/(admin)/_lib/media-upload';
import {
  VERSE_CARD_BACKGROUNDS,
  VERSE_CARD_SIZES,
  verseCardAltText,
  type VerseCardSizeId,
} from './verse-card-size';

type Align = 'left' | 'center' | 'right';

export function VerseCardDesigner({
  initialVerse = '',
  initialReference = '',
  initialTranslation = '',
  onExported,
  onClose,
}: {
  initialVerse?: string;
  initialReference?: string;
  initialTranslation?: string;
  onExported: (result: {
    mediaAssetId: string;
    altText: string;
    url: string;
  }) => void;
  onClose?: () => void;
}): React.ReactElement {
  const t = useTranslations('AdminPastoral');
  const { push } = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [verse, setVerse] = useState(initialVerse);
  const [reference, setReference] = useState(initialReference);
  const [translation, setTranslation] = useState(initialTranslation);
  const [size, setSize] = useState<VerseCardSizeId>('1:1');
  const [bgId, setBgId] = useState<string>('ivory');
  const [align, setAlign] = useState<Align>('center');
  const [exporting, setExporting] = useState(false);

  const dims = VERSE_CARD_SIZES[size];
  const bg =
    VERSE_CARD_BACKGROUNDS.find((b) => b.id === bgId) ?? VERSE_CARD_BACKGROUNDS[0]!;

  const paint = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    await document.fonts.ready;
    const rootStyles = getComputedStyle(document.documentElement);
    const verseFamily =
      rootStyles.getPropertyValue('--font-fraunces').trim() || 'Fraunces';
    const metaFamily =
      rootStyles.getPropertyValue('--font-dm-sans').trim() || 'DM Sans';
    try {
      await Promise.all([
        document.fonts.load(`italic 48px ${verseFamily}`),
        document.fonts.load(`500 24px ${metaFamily}`),
      ]);
    } catch {
      /* proceed with fallbacks */
    }

    if (bg.kind === 'solid') {
      ctx.fillStyle = bg.color;
      ctx.fillRect(0, 0, dims.width, dims.height);
    } else {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, dims.width, dims.height);
          ctx.fillStyle = 'rgba(15, 23, 18, 0.45)';
          ctx.fillRect(0, 0, dims.width, dims.height);
          resolve();
        };
        img.onerror = () => {
          ctx.fillStyle = '#1F3A2E';
          ctx.fillRect(0, 0, dims.width, dims.height);
          resolve();
        };
        img.src = bg.src;
      });
    }

    const ink =
      bg.kind === 'solid' && (bg.id === 'ivory' || bg.id === 'gold')
        ? '#1F3A2E'
        : '#F7F3EA';
    const margin = Math.round(dims.width * 0.1);
    const maxWidth = dims.width - margin * 2;
    let fontSize = Math.round(dims.width * 0.055);
    ctx.fillStyle = ink;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    const x =
      align === 'left'
        ? margin
        : align === 'right'
          ? dims.width - margin
          : dims.width / 2;

    const wrap = (text: string, sizePx: number): string[] => {
      ctx.font = `italic ${sizePx}px ${verseFamily}, Georgia, serif`;
      const words = text.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let line = '';
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      return lines;
    };

    let lines = wrap(verse || '…', fontSize);
    while (lines.length * fontSize * 1.35 > dims.height * 0.55 && fontSize > 28) {
      fontSize -= 2;
      lines = wrap(verse || '…', fontSize);
    }

    const blockHeight = lines.length * fontSize * 1.35;
    let y = dims.height / 2 - blockHeight / 2;
    ctx.font = `italic ${fontSize}px ${verseFamily}, Georgia, serif`;
    for (const line of lines) {
      ctx.fillText(line, x, y);
      y += fontSize * 1.35;
    }

    const meta = [reference, translation].filter(Boolean).join(' · ');
    if (meta) {
      ctx.font = `500 ${Math.round(fontSize * 0.45)}px ${metaFamily}, system-ui, sans-serif`;
      ctx.fillText(meta, x, y + fontSize * 0.6);
    }

    await new Promise<void>((resolve) => {
      const mark = new Image();
      mark.onload = () => {
        const markSize = Math.round(dims.width * 0.07);
        ctx.globalAlpha = 0.85;
        ctx.drawImage(
          mark,
          dims.width - margin - markSize,
          dims.height - margin - markSize,
          markSize,
          markSize,
        );
        ctx.globalAlpha = 1;
        resolve();
      };
      mark.onerror = () => resolve();
      mark.src = '/brand/ekklesia-symbol-transparent.png';
    });
  }, [align, bg, dims.height, dims.width, reference, translation, verse]);

  useEffect(() => {
    void paint();
  }, [paint]);

  const exportCard = async (): Promise<void> => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExporting(true);
    try {
      await paint();
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.92),
      );
      if (!blob) throw new Error('export_failed');
      const file = new File([blob], 'verse-card.webp', {
        type: 'image/webp',
      });
      const uploaded = await uploadFile(file);
      const altText = verseCardAltText(verse, reference);
      onExported({
        mediaAssetId: uploaded.id,
        altText,
        url: uploaded.url,
      });
      push({ tone: 'success', message: t('verseCardExported') });
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : t('verseCardExportFailed'),
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border/70 bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-foreground">
          {t('verseCardTitle')}
        </h2>
        {onClose ? (
          <Button type="button" size="sm" variant="secondary" onClick={onClose}>
            {t('verseCardClose')}
          </Button>
        ) : null}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Field label={t('verseCardVerse')}>
            <Textarea
              rows={4}
              value={verse}
              onChange={(e) => setVerse(e.target.value)}
            />
          </Field>
          <Field label={t('verseCardReference')}>
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <Field label={t('verseCardTranslation')}>
            <Input
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
            />
          </Field>
          <Field label={t('verseCardSize')}>
            <select
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={size}
              onChange={(e) => setSize(e.target.value as VerseCardSizeId)}
            >
              <option value="1:1">1:1 · 1080×1080</option>
              <option value="4:5">4:5 · 1080×1350</option>
            </select>
          </Field>
          <Field label={t('verseCardBackground')}>
            <div className="flex flex-wrap gap-2">
              {VERSE_CARD_BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`h-9 w-9 overflow-hidden rounded-md border focus-ring ${
                    bgId === b.id
                      ? 'border-[color:var(--brand-gold)]'
                      : 'border-border'
                  }`}
                  aria-pressed={bgId === b.id}
                  aria-label={b.id}
                  onClick={() => setBgId(b.id)}
                  style={
                    b.kind === 'solid'
                      ? { backgroundColor: b.color }
                      : {
                          backgroundImage: `url(${b.src})`,
                          backgroundSize: 'cover',
                        }
                  }
                />
              ))}
            </div>
          </Field>
          <Field label={t('verseCardAlign')}>
            <div className="flex gap-2">
              {(['left', 'center', 'right'] as Align[]).map((a) => (
                <Button
                  key={a}
                  type="button"
                  size="sm"
                  variant={align === a ? 'primary' : 'secondary'}
                  aria-pressed={align === a}
                  onClick={() => setAlign(a)}
                >
                  {t(`verseCardAlign_${a}`)}
                </Button>
              ))}
            </div>
          </Field>
          <Button
            type="button"
            loading={exporting}
            onClick={() => void exportCard()}
          >
            {t('verseCardExport')}
          </Button>
        </div>
        <div className="flex items-center justify-center rounded-lg bg-surface-muted p-3">
          <canvas
            ref={canvasRef}
            className="max-h-[28rem] w-full max-w-full rounded-md shadow-card"
            style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
          />
        </div>
      </div>
    </div>
  );
}
