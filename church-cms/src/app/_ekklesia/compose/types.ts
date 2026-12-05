/** Shared Quick Post types (Meta-simple Pick → Edit → Caption → Share). */

export type QuickPostStage = 'pick' | 'edit' | 'caption';

export type AspectPreset = '1:1' | '4:5' | '16:9';

export type ImageAdjustments = {
  brightness: number;
  contrast: number;
  warmth: number;
};

export type ImageEditState = {
  aspect: AspectPreset;
  /** Normalised crop origin (0–1) within the rotated bitmap. */
  cropX: number;
  cropY: number;
  rotation: 0 | 90 | 180 | 270;
  adjustments: ImageAdjustments;
  presetId: string;
};

export type LocalMediaItem = {
  localId: string;
  file: File;
  previewUrl: string;
  kind: 'image' | 'video';
  edit: ImageEditState;
  altText: string;
};

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  warmth: 0,
};

export const DEFAULT_IMAGE_EDIT: ImageEditState = {
  aspect: '4:5',
  cropX: 0.5,
  cropY: 0.5,
  rotation: 0,
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  presetId: 'none',
};

export type FilterPreset = {
  id: string;
  labelKey: string;
  adjustments: ImageAdjustments;
};

/** Tasteful presets built only from brightness / contrast / warmth (decision 13). */
export const FILTER_PRESETS: FilterPreset[] = [
  {
    id: 'none',
    labelKey: 'presetNone',
    adjustments: { brightness: 0, contrast: 0, warmth: 0 },
  },
  {
    id: 'soft',
    labelKey: 'presetSoft',
    adjustments: { brightness: 8, contrast: -6, warmth: 6 },
  },
  {
    id: 'bright',
    labelKey: 'presetBright',
    adjustments: { brightness: 14, contrast: 4, warmth: 0 },
  },
  {
    id: 'warm',
    labelKey: 'presetWarm',
    adjustments: { brightness: 4, contrast: 2, warmth: 18 },
  },
  {
    id: 'cool',
    labelKey: 'presetCool',
    adjustments: { brightness: 2, contrast: 4, warmth: -16 },
  },
  {
    id: 'contrast',
    labelKey: 'presetContrast',
    adjustments: { brightness: 0, contrast: 16, warmth: 0 },
  },
];

export type AudienceChip = {
  label: string;
  value: string;
};

export type QuickPostAdapterResult = {
  ok: boolean;
  message?: string;
};

export type QuickPostAdapter = {
  /** Primary CTA label (Publish / Submit for approval / Submit for review). */
  primaryCtaLabel: string;
  /** Whether Save as draft is available (staff only). */
  supportsDraft: boolean;
  /** Audience chip shown while composing. */
  audience: AudienceChip;
  /** Optional overflow links (e.g. Full Studio). */
  overflowItems?: Array<{
    id: string;
    label: string;
    onClick: () => void;
  }>;
  onShare: (input: {
    caption: string;
    media: LocalMediaItem[];
    /** Solid bg for text-only church posts; omitted when media present. */
    textBackgroundId?: string | null;
  }) => Promise<QuickPostAdapterResult>;
  onSaveDraft?: (input: {
    caption: string;
    media: LocalMediaItem[];
    textBackgroundId?: string | null;
  }) => Promise<QuickPostAdapterResult>;
};
