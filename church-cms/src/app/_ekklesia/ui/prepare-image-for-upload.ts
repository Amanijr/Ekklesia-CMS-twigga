/** Skip work when the file is already tiny. */
const SKIP_BELOW_BYTES = 400_000;

/** Long-edge cap — enough for cover/hero and retina avatars. */
const MAX_EDGE = 2048;

/**
 * Soft target under Vercel’s ~4.5MB serverless request body cap
 * (multipart overhead included). Quality steps drop until we fit.
 */
const TARGET_MAX_BYTES = 1_800_000;

const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52] as const;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

/**
 * Client-side downscale + re-encode before upload.
 *
 * Phone JPEGs often sit under 2048px yet still exceed platform body limits
 * (Vercel 413). Always re-encode when over {@link SKIP_BELOW_BYTES}, not only
 * when dimensions exceed {@link MAX_EDGE}.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  if (file.size <= SKIP_BELOW_BYTES) return file;

  const bitmap = await createImageBitmap(file);
  try {
    const longEdge = Math.max(bitmap.width, bitmap.height);
    const scale = longEdge > MAX_EDGE ? MAX_EDGE / longEdge : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const keepPng = file.type === 'image/png';
    let best: Blob | null = null;

    if (keepPng) {
      best = await canvasToBlob(canvas, 'image/png');
      if (best && best.size > TARGET_MAX_BYTES) {
        for (const quality of QUALITY_STEPS) {
          const webp = await canvasToBlob(canvas, 'image/webp', quality);
          if (!webp) continue;
          if (!best || webp.size < best.size) best = webp;
          if (best.size <= TARGET_MAX_BYTES) break;
        }
      }
    } else {
      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, 'image/webp', quality);
        if (!blob) continue;
        best = blob;
        if (blob.size <= TARGET_MAX_BYTES) break;
      }
    }

    if (!best || best.size >= file.size) return file;

    const ext = best.type === 'image/png' ? 'png' : 'webp';
    const name = file.name.replace(/\.[^.]+$/, '') + `.${ext}`;
    return new File([best], name, { type: best.type });
  } finally {
    bitmap.close();
  }
}
