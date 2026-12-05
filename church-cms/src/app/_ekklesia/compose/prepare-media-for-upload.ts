import { applyImageEdits } from './apply-image-edits';
import type { LocalMediaItem } from './types';

/**
 * Apply Edit-stage transforms for images; pass videos through unchanged.
 */
export async function prepareMediaForUpload(
  items: LocalMediaItem[],
): Promise<LocalMediaItem[]> {
  const out: LocalMediaItem[] = [];
  for (const item of items) {
    if (item.kind === 'image') {
      const file = await applyImageEdits(item.file, item.edit);
      out.push({ ...item, file });
    } else {
      out.push(item);
    }
  }
  return out;
}

export function titleFromCaption(caption: string, fallback: string): string {
  const line = caption
    .trim()
    .split(/\n/)
    .map((s) => s.trim())
    .find(Boolean);
  if (!line) return fallback;
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}
