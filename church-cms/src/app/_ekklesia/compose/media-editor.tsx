'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/app/_ekklesia/ui';
import { previewCssFilter } from './apply-image-edits';
import {
  FILTER_PRESETS,
  type AspectPreset,
  type ImageEditState,
  type LocalMediaItem,
} from './types';

const ASPECTS: AspectPreset[] = ['1:1', '4:5', '16:9'];

type Props = {
  items: LocalMediaItem[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onChangeEdit: (localId: string, edit: ImageEditState) => void;
};

function nextRotation(
  current: ImageEditState['rotation'],
): ImageEditState['rotation'] {
  return ((current + 90) % 360) as ImageEditState['rotation'];
}

/**
 * Middle Quick Post Edit stage: crop aspect, rotate, adjustments, presets.
 */
export function MediaEditor({
  items,
  activeIndex,
  onActiveIndexChange,
  onChangeEdit,
}: Props): React.ReactElement {
  const t = useTranslations('QuickPost');
  const item = items[activeIndex];
  if (!item) {
    return (
      <p className="px-4 py-8 text-sm text-muted-foreground">{t('noMedia')}</p>
    );
  }

  const edit = item.edit;
  const isVideo = item.kind === 'video';

  const patch = (partial: Partial<ImageEditState>) => {
    onChangeEdit(item.localId, { ...edit, ...partial });
  };

  const setAdjustment = (
    key: keyof ImageEditState['adjustments'],
    value: number,
  ) => {
    patch({
      presetId: 'custom',
      adjustments: { ...edit.adjustments, [key]: value },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {items.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto px-1 pb-1">
          {items.map((m, i) => (
            <button
              key={m.localId}
              type="button"
              onClick={() => onActiveIndexChange(i)}
              className={
                'h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 focus-ring ' +
                (i === activeIndex
                  ? 'border-brand-gold'
                  : 'border-transparent opacity-70')
              }
              aria-label={t('mediaThumb', { n: i + 1 })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={m.previewUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}

      <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-charcoal/95">
        <div
          className="relative mx-auto w-full"
          style={{
            aspectRatio:
              edit.aspect === '1:1'
                ? '1 / 1'
                : edit.aspect === '4:5'
                  ? '4 / 5'
                  : '16 / 9',
          }}
        >
          {isVideo ? (
            <video
              src={item.previewUrl}
              className="h-full w-full object-cover"
              muted
              playsInline
              controls
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.previewUrl}
              alt=""
              className="h-full w-full object-cover"
              style={{
                filter: previewCssFilter(edit),
                transform: `rotate(${edit.rotation}deg)`,
              }}
            />
          )}
        </div>
      </div>

      {isVideo ? (
        <p className="text-center text-sm text-muted-foreground">
          {t('videoEditHint')}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {ASPECTS.map((a) => (
              <Button
                key={a}
                type="button"
                size="sm"
                variant={edit.aspect === a ? 'gold' : 'secondary'}
                onClick={() => patch({ aspect: a })}
              >
                {a}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => patch({ rotation: nextRotation(edit.rotation) })}
            >
              {t('rotate')}
            </Button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  patch({
                    presetId: preset.id,
                    adjustments: { ...preset.adjustments },
                  })
                }
                className={
                  'flex shrink-0 flex-col items-center gap-1 rounded-lg px-2 py-1 focus-ring ' +
                  (edit.presetId === preset.id
                    ? 'bg-brand-gold-tint text-foreground'
                    : 'text-muted-foreground')
                }
              >
                <span
                  className="h-12 w-12 overflow-hidden rounded-md border border-border"
                  style={{
                    backgroundImage: `url(${item.previewUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: previewCssFilter({
                      ...edit,
                      adjustments: preset.adjustments,
                    }),
                  }}
                  aria-hidden
                />
                <span className="text-xs">
                  {t(preset.labelKey as 'presetNone')}
                </span>
              </button>
            ))}
          </div>

          <div className="grid gap-3 px-1">
            {(
              [
                ['brightness', edit.adjustments.brightness],
                ['contrast', edit.adjustments.contrast],
                ['warmth', edit.adjustments.warmth],
              ] as const
            ).map(([key, value]) => (
              <label key={key} className="grid gap-1 text-xs text-muted-foreground">
                <span className="flex justify-between">
                  <span>{t(key)}</span>
                  <span>{value}</span>
                </span>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={value}
                  onChange={(e) =>
                    setAdjustment(key, Number(e.target.value))
                  }
                  className="w-full accent-[color:var(--brand-gold)]"
                />
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
