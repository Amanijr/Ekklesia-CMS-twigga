/**
 * Unified member feed / Post model (Phase A).
 *
 * Pastoral + announcements map into this shape today.
 * Reserved sources (`member_post`, `community_post`) can join later
 * without rewriting Home.
 */

export const MEMBER_FEED_SOURCES = [
  'pastoral',
  'announcement',
  'member_post',
  // Reserved (not emitted yet):
  // 'community_post',
] as const;
export type MemberFeedSource = (typeof MEMBER_FEED_SOURCES)[number];

/** Surfaces a post may appear on. */
export const MEMBER_POST_SURFACES = [
  'home',
  'spiritual_growth',
  'notifications',
] as const;
export type MemberPostSurface = (typeof MEMBER_POST_SURFACES)[number];

export interface MemberPostAuthor {
  label: string | null;
  kind: 'church' | 'ministry' | 'person' | 'system';
  /** Optional avatar / unit logo URL when available. */
  avatarUrl?: string | null;
  /** First letters for avatar fallback (ministry / person). */
  initials?: string | null;
}

export interface MemberPostMediaVariants {
  thumb: string;
  card: string;
  /** Omitted on list DTOs; present on detail / viewer. */
  full?: string;
}

export interface MemberPostMedia {
  id: string;
  mediaAssetId: string | null;
  role: string;
  url: string;
  kind: 'image' | 'audio' | 'video' | 'document' | 'other';
  contentType: string | null;
  variants?: MemberPostMediaVariants | null;
  blurDataUrl?: string | null;
  altText?: string | null;
  aspect?: '16:9' | '4:5' | '1:1' | null;
  focal?: { x: number; y: number } | null;
  posterUrl?: string | null;
  durationSeconds?: number | null;
  external?: {
    provider: string;
    id: string;
    url: string | null;
  } | null;
}

export interface MemberPostAudience {
  type: 'all_members' | 'organisational_unit' | 'unknown';
  organisationalUnitId: string | null;
}

export interface MemberPostEngagementPolicy {
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  /** Share/repost — reserved; false until Phase C. */
  shareEnabled: boolean;
}

export interface MemberPostEngagementSummary {
  reactionTotal: number;
  commentTotal: number;
  /** Present when the viewer already reacted. */
  myReaction: string | null;
  /** Viewer has bookmarked this post (private). */
  saved?: boolean;
  /** Soft counts shown on official posts; false for future member posts. */
  showCounts?: boolean;
}

/**
 * Canonical Post DTO for Home (and future Community feed).
 * Legacy fields (`summary`, `bodyPreview`, `coverUrl`, `authorLabel`,
 * `sourceLabel`) remain for older clients.
 */
export interface MemberFeedItem {
  /** Stable composite key: `${source}:${id}` */
  key: string;
  source: MemberFeedSource;
  sourceId: string;
  contentType: string;
  status: 'published';
  title: string;
  /** Short lede when authors set one. */
  summary: string | null;
  /** Truncated body/verse for list cards. */
  bodyPreview: string | null;
  publishedAt: string;
  /** Set when a publisher live-edited after publish (B4). */
  editedAt?: string | null;
  href: string;
  /** Convenience: first image/cover URL. */
  coverUrl: string | null;
  /** WhatsApp-style solid bg for short text-only pastoral posts. */
  textBackgroundId?: string | null;
  textBackground?: { id: string; color: string; ink: string } | null;
  /** @deprecated Prefer `author.label`. */
  authorLabel: string | null;
  /** Human badge: pastoral | ministry | announcement | … */
  sourceLabel: string;

  author: MemberPostAuthor;
  media: MemberPostMedia[];
  audience: MemberPostAudience[];
  surfaces: MemberPostSurface[];
  engagementPolicy: MemberPostEngagementPolicy;
  engagement: MemberPostEngagementSummary;
  /** Optional deep links from composer (event / venue / ministry tags). */
  links?: {
    event?: { id: string; title: string; href: string } | null;
    venue?: { id: string; name: string; addressLine: string | null } | null;
    ministryTags?: Array<{ id: string; name: string }>;
  };
}

export interface MemberFeedPage {
  items: MemberFeedItem[];
  nextCursor: string | null;
}

/** Alias used in docs / Phase B composer contracts. */
export type UnifiedPost = MemberFeedItem;
