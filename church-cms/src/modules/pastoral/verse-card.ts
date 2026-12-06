/** Shared verse-card export helpers (Phase B5) — kept in modules for tests. */

export type VerseCardSizeId = '1:1' | '4:5';

export const VERSE_CARD_SIZES: Record<
  VerseCardSizeId,
  { width: number; height: number }
> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

export const VERSE_CARD_BACKGROUNDS = [
  { id: 'ivory', kind: 'solid' as const, color: '#F7F3EA' },
  { id: 'forest', kind: 'solid' as const, color: '#1F3A2E' },
  { id: 'gold', kind: 'solid' as const, color: '#C6A15B' },
  {
    id: 'worship',
    kind: 'image' as const,
    src: '/brand/imagery/worship-cross.jpg',
  },
  {
    id: 'faith',
    kind: 'image' as const,
    src: '/brand/imagery/faith-hill.jpg',
  },
  {
    id: 'hero',
    kind: 'image' as const,
    src: '/brand/imagery/hero-church.jpg',
  },
] as const;

export function verseCardAltText(verse: string, reference: string): string {
  return [verse.trim(), reference.trim()].filter(Boolean).join(' — ');
}

export function verseCardOutputDimensions(size: VerseCardSizeId): {
  width: number;
  height: number;
} {
  return VERSE_CARD_SIZES[size];
}
