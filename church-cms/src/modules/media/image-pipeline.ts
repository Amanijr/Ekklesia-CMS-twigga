import path from 'node:path';
import sharp from 'sharp';
import { absolutePathForKey, getMediaStorage } from './storage';

const VARIANT_WIDTHS = {
  thumb: 320,
  card: 720,
  full: 1440,
} as const;

const WEBP_QUALITY = 78;
const MAX_INPUT_PIXELS = 40_000_000;

export type ImageVariants = {
  thumb: string;
  card: string;
  full: string;
};

export type ImagePipelineResult = {
  widthPx: number;
  heightPx: number;
  /** Storage keys relative to the media root. */
  variants: ImageVariants;
  blurDataUrl: string;
  /** Sanitized original bytes (EXIF/GPS stripped). */
  sanitizedOriginal: Buffer;
  /** Content type after sanitize (GIF kept as GIF; others JPEG/PNG/WebP → WebP or original format without meta). */
  sanitizedContentType: string;
};

function isGif(contentType: string | undefined, input: Buffer): boolean {
  if (contentType === 'image/gif') return true;
  return input.length >= 6 && input.subarray(0, 6).toString('ascii').startsWith('GIF');
}

/**
 * Auto-orient, strip metadata, build thumb/card/full WebP variants and a
 * tiny blur placeholder. Never upscales. GIFs keep the animated original;
 * variants are static from the first frame.
 */
export async function processImageBuffer(
  input: Buffer,
  opts: {
    assetId: string;
    churchId: string;
    contentType?: string;
  },
): Promise<ImagePipelineResult> {
  const base = sharp(input, {
    limitInputPixels: MAX_INPUT_PIXELS,
    animated: false,
  }).rotate();

  const meta = await base.metadata();
  const widthPx = meta.width ?? 0;
  const heightPx = meta.height ?? 0;
  if (widthPx < 1 || heightPx < 1) {
    throw new Error('image_pipeline: could not read dimensions');
  }

  const gif = isGif(opts.contentType, input);
  let sanitizedOriginal: Buffer;
  let sanitizedContentType: string;

  if (gif) {
    // Keep animated original bytes as-is (no metadata strip that would flatten).
    sanitizedOriginal = input;
    sanitizedContentType = 'image/gif';
  } else {
    // Re-encode without metadata (EXIF/GPS/XMP removed).
    sanitizedOriginal = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .toFormat(meta.format === 'png' ? 'png' : 'jpeg', {
        quality: meta.format === 'png' ? undefined : 92,
      })
      .toBuffer();
    sanitizedContentType = meta.format === 'png' ? 'image/png' : 'image/jpeg';
  }

  const sourceForVariants = gif
    ? sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, pages: 1 }).rotate()
    : sharp(sanitizedOriginal, { limitInputPixels: MAX_INPUT_PIXELS });

  const variants: ImageVariants = {
    thumb: `${opts.churchId}/variants/${opts.assetId}/thumb.webp`,
    card: `${opts.churchId}/variants/${opts.assetId}/card.webp`,
    full: `${opts.churchId}/variants/${opts.assetId}/full.webp`,
  };

  for (const [name, maxWidth] of Object.entries(VARIANT_WIDTHS) as Array<
    [keyof typeof VARIANT_WIDTHS, number]
  >) {
    const width = Math.min(maxWidth, widthPx);
    const buf = await sourceForVariants
      .clone()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
    await getMediaStorage().put(variants[name], buf, {
      contentType: 'image/webp',
    });
  }

  const blurBuf = await sourceForVariants
    .clone()
    .resize({ width: 16, withoutEnlargement: true })
    .webp({ quality: 40 })
    .toBuffer();
  const blurDataUrl = `data:image/webp;base64,${blurBuf.toString('base64')}`;

  return {
    widthPx,
    heightPx,
    variants,
    blurDataUrl,
    sanitizedOriginal,
    sanitizedContentType,
  };
}

/** Absolute path helper for tests / backfill. */
export function variantAbsolutePath(storageKey: string): string {
  return absolutePathForKey(storageKey);
}

export function variantDirForAsset(churchId: string, assetId: string): string {
  return path.join(churchId, 'variants', assetId);
}
