import type { AspectPreset, ImageEditState } from './types';

const MAX_EDGE = 2048;
const OUTPUT_QUALITY = 0.86;

function aspectRatio(aspect: AspectPreset): number {
  if (aspect === '1:1') return 1;
  if (aspect === '4:5') return 4 / 5;
  return 16 / 9;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * Map -100..100 warmth to a mild sepia / cool CSS-like colour matrix on canvas.
 */
function applyWarmth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  warmth: number,
): void {
  if (warmth === 0) return;
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const t = warmth / 100;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    if (t > 0) {
      data[i] = clamp(r + 28 * t, 0, 255);
      data[i + 1] = clamp(g + 12 * t, 0, 255);
      data[i + 2] = clamp(b - 18 * t, 0, 255);
    } else {
      const c = -t;
      data[i] = clamp(r - 12 * c, 0, 255);
      data[i + 1] = clamp(g + 4 * c, 0, 255);
      data[i + 2] = clamp(b + 22 * c, 0, 255);
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * Apply crop, rotation, and basic adjustments; return a WebP/JPEG File ready for upload.
 */
export async function applyImageEdits(
  source: File,
  edit: ImageEditState,
): Promise<File> {
  if (!source.type.startsWith('image/') || source.type === 'image/gif') {
    return source;
  }

  const bitmap = await createImageBitmap(source);
  try {
    const rotation = edit.rotation;
    const swapped = rotation === 90 || rotation === 270;
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    const rotW = swapped ? srcH : srcW;
    const rotH = swapped ? srcW : srcH;

    // Draw rotated full frame into an offscreen canvas.
    const rotated = document.createElement('canvas');
    rotated.width = rotW;
    rotated.height = rotH;
    const rctx = rotated.getContext('2d');
    if (!rctx) return source;
    rctx.translate(rotW / 2, rotH / 2);
    rctx.rotate((rotation * Math.PI) / 180);
    rctx.drawImage(bitmap, -srcW / 2, -srcH / 2);

    const targetRatio = aspectRatio(edit.aspect);
    let cropW: number;
    let cropH: number;
    if (rotW / rotH > targetRatio) {
      cropH = rotH;
      cropW = rotH * targetRatio;
    } else {
      cropW = rotW;
      cropH = rotW / targetRatio;
    }

    const maxX = Math.max(0, rotW - cropW);
    const maxY = Math.max(0, rotH - cropH);
    const cropX = clamp(edit.cropX, 0, 1) * maxX;
    const cropY = clamp(edit.cropY, 0, 1) * maxY;

    let outW = Math.round(cropW);
    let outH = Math.round(cropH);
    const longEdge = Math.max(outW, outH);
    if (longEdge > MAX_EDGE) {
      const scale = MAX_EDGE / longEdge;
      outW = Math.round(outW * scale);
      outH = Math.round(outH * scale);
    }

    const out = document.createElement('canvas');
    out.width = Math.max(1, outW);
    out.height = Math.max(1, outH);
    const octx = out.getContext('2d');
    if (!octx) return source;

    const { brightness, contrast } = edit.adjustments;
    const b = 1 + brightness / 100;
    const c = 1 + contrast / 100;
    octx.filter = `brightness(${b}) contrast(${c})`;
    octx.drawImage(
      rotated,
      cropX,
      cropY,
      cropW,
      cropH,
      0,
      0,
      out.width,
      out.height,
    );
    octx.filter = 'none';
    applyWarmth(octx, out.width, out.height, edit.adjustments.warmth);

    const mime =
      source.type === 'image/png' ? 'image/png' : 'image/webp';
    const blob = await new Promise<Blob | null>((resolve) => {
      out.toBlob((b) => resolve(b), mime, OUTPUT_QUALITY);
    });
    if (!blob) return source;
    const ext = mime === 'image/png' ? 'png' : 'webp';
    const name = source.name.replace(/\.[^.]+$/, '') + `-edited.${ext}`;
    return new File([blob], name, { type: mime });
  } finally {
    bitmap.close();
  }
}

/** CSS filter string for live preview (warmth approximated via sepia/hue). */
export function previewCssFilter(edit: ImageEditState): string {
  const { brightness, contrast, warmth } = edit.adjustments;
  const b = 1 + brightness / 100;
  const c = 1 + contrast / 100;
  const sepia = Math.max(0, warmth) / 200;
  const hue = warmth < 0 ? warmth * 0.35 : warmth * 0.15;
  return `brightness(${b}) contrast(${c}) sepia(${sepia}) hue-rotate(${hue}deg)`;
}
