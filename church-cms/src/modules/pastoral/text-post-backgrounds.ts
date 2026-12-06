/**
 * WhatsApp-style solid backgrounds for short text-only church Quick Posts.
 * Ids are persisted on pastoral_contents.text_background_id.
 */

export const TEXT_POST_BACKGROUND_MAX_CHARS = 130;

export const TEXT_POST_BACKGROUNDS = [
  { id: 'ivory', color: '#F7F3EA', ink: '#1B2A24' },
  { id: 'forest', color: '#1F3A2E', ink: '#F7F3EA' },
  { id: 'gold', color: '#C6A15B', ink: '#1B2A24' },
  { id: 'charcoal', color: '#2C2A26', ink: '#F7F3EA' },
  { id: 'sage', color: '#5F7A6A', ink: '#F7F3EA' },
  { id: 'sky', color: '#3D5A6C', ink: '#F7F3EA' },
  { id: 'wine', color: '#6B3A3A', ink: '#F7F3EA' },
] as const;

export type TextPostBackgroundId = (typeof TEXT_POST_BACKGROUNDS)[number]['id'];

export type TextPostBackground = (typeof TEXT_POST_BACKGROUNDS)[number];

const BY_ID = new Map<string, TextPostBackground>(
  TEXT_POST_BACKGROUNDS.map((b) => [b.id, b]),
);

export function isTextPostBackgroundId(
  value: string | null | undefined,
): value is TextPostBackgroundId {
  return typeof value === 'string' && BY_ID.has(value);
}

export function resolveTextPostBackground(
  id: string | null | undefined,
): TextPostBackground | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

export const TEXT_POST_BACKGROUND_IDS = TEXT_POST_BACKGROUNDS.map(
  (b) => b.id,
) as [TextPostBackgroundId, ...TextPostBackgroundId[]];
