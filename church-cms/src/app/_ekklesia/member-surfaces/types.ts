/** Shared presentational props for member surfaces used in live UI + composer preview. */

export type SurfaceMedia = {
  id: string;
  mediaAssetId?: string | null;
  role?: string;
  url?: string | null;
  kind?: 'image' | 'audio' | 'video' | 'document' | 'other' | string;
  contentType?: string | null;
  variants?: {
    thumb: string;
    card: string;
    full: string;
  } | null;
  blurDataUrl?: string | null;
  altText?: string | null;
  aspect?: '16:9' | '4:5' | '1:1' | null;
  focal?: { x: number; y: number } | null;
  posterUrl?: string | null;
  durationSeconds?: number | null;
  originalFileName?: string | null;
  external?: {
    provider: string;
    id: string;
    url: string | null;
  } | null;
};

export type SurfacePost = {
  key?: string;
  source: 'pastoral' | 'announcement' | string;
  sourceId: string;
  contentType: string;
  title: string;
  summary: string | null;
  bodyPreview: string | null;
  body?: string | null;
  verseText?: string | null;
  bibleTranslation?: string | null;
  speakerName?: string | null;
  sermonDate?: string | null;
  scriptureReferences?: string[];
  prayerPoints?: string[];
  reflectionQuestions?: string[];
  publishedAt: string;
  editedAt?: string | null;
  href: string;
  coverUrl: string | null;
  textBackgroundId?: string | null;
  textBackground?: { id: string; color: string; ink: string } | null;
  authorLabel: string | null;
  sourceLabel: string;
  author?: {
    label: string | null;
    kind: 'church' | 'ministry' | 'person' | 'system';
    avatarUrl?: string | null;
    initials?: string | null;
  };
  media?: ReadonlyArray<SurfaceMedia>;
  links?: {
    event?: { id: string; title: string; href: string } | null;
    venue?: { id: string; name: string; addressLine: string | null } | null;
    ministryTags?: Array<{ id: string; name: string }>;
  };
  engagementPolicy?: {
    reactionsEnabled: boolean;
    commentsEnabled: boolean;
    repliesEnabled: boolean;
    shareEnabled: boolean;
  };
  engagement?: {
    reactionTotal: number;
    commentTotal: number;
    myReaction: string | null;
    saved?: boolean;
    showCounts?: boolean;
  };
};

export type SpiritualGrowthTileItem = {
  id: string;
  contentType: string;
  title: string;
  summary: string | null;
  bodyPreview: string | null;
  verseText: string | null;
  speakerName?: string | null;
  authorLabel: string | null;
  publishedAt: string | null;
  coverUrl: string | null;
  href: string;
};

export type NotificationRowItem = {
  id: string;
  title: string;
  summary: string | null;
  href: string;
  publishedAt?: string;
};
