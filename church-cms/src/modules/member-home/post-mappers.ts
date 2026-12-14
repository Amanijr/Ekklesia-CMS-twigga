import { resolveTextPostBackground } from '@/modules/pastoral/text-post-backgrounds';
import type {
  MemberFeedItem,
  MemberPostAudience,
  MemberPostEngagementPolicy,
  MemberPostEngagementSummary,
  MemberPostMedia,
  MemberPostSurface,
} from './feed-types';

function previewText(value: string | null | undefined, max = 160): string | null {
  if (!value) return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function coverUrl(mediaId: string | null | undefined): string | null {
  return mediaId ? `/api/v1/media/${mediaId}/content?size=card` : null;
}

function sizedMediaUrl(assetId: string, size: 'thumb' | 'card'): string {
  return `/api/v1/media/${assetId}/content?size=${size}`;
}

/** List DTO: card/thumb only — never original or `full`. */
export function toListMedia(media: MemberPostMedia[]): MemberPostMedia[] {
  return media.map((m) => {
    if (m.kind !== 'image') return m;
    const assetId = m.mediaAssetId;
    const cardUrl =
      m.variants?.card ??
      (assetId
        ? sizedMediaUrl(assetId, 'card')
        : m.url.includes('?size=')
          ? m.url.replace(/size=\w+/, 'size=card')
          : `${m.url}?size=card`);
    const thumbUrl =
      m.variants?.thumb ??
      (assetId
        ? sizedMediaUrl(assetId, 'thumb')
        : cardUrl.replace('size=card', 'size=thumb'));
    return {
      ...m,
      url: cardUrl,
      variants: { thumb: thumbUrl, card: cardUrl },
    };
  });
}

function authorInitials(label: string | null | undefined): string | null {
  if (!label) return null;
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function mediaKind(
  contentType: string | null | undefined,
  role: string,
): MemberPostMedia['kind'] {
  const ct = (contentType ?? '').toLowerCase();
  if (ct.startsWith('image/') || role === 'cover' || role === 'thumbnail') {
    return 'image';
  }
  if (ct.startsWith('audio/') || role === 'audio') return 'audio';
  if (ct.startsWith('video/') || role === 'video' || ct === 'video/youtube') {
    return 'video';
  }
  if (
    ct.includes('pdf') ||
    ct.includes('document') ||
    role === 'document' ||
    role === 'attachment'
  ) {
    return 'document';
  }
  return 'other';
}

const EMPTY_ENGAGEMENT: MemberPostEngagementSummary = {
  reactionTotal: 0,
  commentTotal: 0,
  myReaction: null,
  saved: false,
  showCounts: true,
};

const ANNOUNCEMENT_POLICY: MemberPostEngagementPolicy = {
  reactionsEnabled: false,
  commentsEnabled: false,
  repliesEnabled: false,
  shareEnabled: false,
};

export function mapPastoralToUnifiedPost(input: {
  id: string;
  contentType: string;
  title: string;
  summary: string | null;
  body: string | null;
  verseText: string | null;
  authorLabel: string | null;
  speakerName: string | null;
  coverMediaId: string | null;
  textBackgroundId?: string | null;
  publishedAt: Date | null;
  editedAt?: Date | null;
  createdAt: Date;
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  shareEnabled?: boolean;
  authoringUnitId?: string | null;
  authoringUnitName?: string | null;
  churchName?: string | null;
  /** Tenant logo URL for church-authored posts (not the system mark). */
  churchLogoUrl?: string | null;
  audiences?: Array<{
    audienceType: string;
    organisationalUnitId: string | null;
  }>;
  media?: MemberPostMedia[];
  engagement?: MemberPostEngagementSummary;
  links?: MemberFeedItem['links'];
}): MemberFeedItem {
  const publishedAt =
    input.publishedAt?.toISOString() ?? input.createdAt.toISOString();
  const ministryAuthor =
    Boolean(input.authoringUnitId) ||
    input.contentType === 'ministry_publication';
  const authorLabel =
    input.authoringUnitName ??
    input.authorLabel ??
    input.speakerName ??
    input.churchName ??
    null;
  const sourceLabel = ministryAuthor ? 'ministry' : 'pastoral';

  const media: MemberPostMedia[] = toListMedia(
    (input.media ?? []).map((m) => ({
      ...m,
      kind: m.kind || mediaKind(m.contentType, m.role),
    })),
  );

  if (
    input.coverMediaId &&
    !media.some((m) => m.mediaAssetId === input.coverMediaId)
  ) {
    media.unshift({
      id: `cover:${input.coverMediaId}`,
      mediaAssetId: input.coverMediaId,
      role: 'cover',
      url: `/api/v1/media/${input.coverMediaId}/content?size=card`,
      kind: 'image',
      contentType: null,
      variants: {
        thumb: `/api/v1/media/${input.coverMediaId}/content?size=thumb`,
        card: `/api/v1/media/${input.coverMediaId}/content?size=card`,
      },
    });
  }

  const surfaces: MemberPostSurface[] = [];
  if (input.showInHome) surfaces.push('home');
  if (input.showInSpiritualGrowth) surfaces.push('spiritual_growth');
  if (input.showInHome) surfaces.push('notifications');

  const audience: MemberPostAudience[] =
    input.audiences && input.audiences.length > 0
      ? input.audiences.map((a) => ({
          type:
            a.audienceType === 'organisational_unit'
              ? 'organisational_unit'
              : a.audienceType === 'all_members'
                ? 'all_members'
                : 'unknown',
          organisationalUnitId: a.organisationalUnitId,
        }))
      : [{ type: 'all_members', organisationalUnitId: null }];

  const coverFromMedia =
    media.find((m) => m.kind === 'image')?.variants?.card ??
    media.find((m) => m.kind === 'image')?.url ??
    media.find((m) => m.posterUrl)?.posterUrl ??
    null;

  const hasMedia =
    Boolean(input.coverMediaId) ||
    media.some((m) => m.kind === 'image' || m.kind === 'video');
  const textBg = hasMedia
    ? null
    : resolveTextPostBackground(input.textBackgroundId);

  return {
    key: `pastoral:${input.id}`,
    source: 'pastoral',
    sourceId: input.id,
    contentType: input.contentType,
    status: 'published',
    title: input.title,
    summary: input.summary,
    bodyPreview: previewText(input.verseText ?? input.body),
    publishedAt,
    editedAt: input.editedAt?.toISOString() ?? null,
    href: `/spiritual-growth/${input.id}`,
    coverUrl: coverUrl(input.coverMediaId) ?? coverFromMedia,
    textBackgroundId: textBg?.id ?? null,
    textBackground: textBg
      ? { id: textBg.id, color: textBg.color, ink: textBg.ink }
      : null,
    authorLabel,
    sourceLabel,
    author: {
      label: authorLabel,
      kind: sourceLabel === 'ministry' ? 'ministry' : 'church',
      initials: authorInitials(authorLabel),
      avatarUrl:
        sourceLabel === 'ministry' ? null : (input.churchLogoUrl ?? null),
    },
    media,
    audience,
    surfaces,
    engagementPolicy: {
      reactionsEnabled: input.reactionsEnabled,
      commentsEnabled: input.commentsEnabled,
      repliesEnabled: input.repliesEnabled,
      shareEnabled: input.shareEnabled ?? false,
    },
    engagement: input.engagement ?? EMPTY_ENGAGEMENT,
    links: input.links,
  };
}

const MEMBER_POST_POLICY: MemberPostEngagementPolicy = {
  reactionsEnabled: true,
  commentsEnabled: true,
  repliesEnabled: true,
  shareEnabled: false,
};

const MEMBER_POST_ENGAGEMENT: MemberPostEngagementSummary = {
  reactionTotal: 0,
  commentTotal: 0,
  myReaction: null,
  saved: false,
  showCounts: false,
};

export function mapMemberPostToUnifiedPost(input: {
  id: string;
  body: string;
  publishedAt: Date | string | null;
  editedAt?: Date | string | null;
  displayName: string | null;
  media?: MemberPostMedia[];
  engagement?: MemberPostEngagementSummary;
}): MemberFeedItem {
  const publishedAt =
    typeof input.publishedAt === 'string'
      ? input.publishedAt
      : (input.publishedAt?.toISOString() ?? new Date().toISOString());
  const editedAt =
    typeof input.editedAt === 'string'
      ? input.editedAt
      : (input.editedAt?.toISOString() ?? null);
  const media = toListMedia(input.media ?? []);
  const coverFromMedia =
    media.find((m) => m.kind === 'image')?.variants?.card ??
    media.find((m) => m.kind === 'image')?.url ??
    null;
  const authorLabel = input.displayName ?? 'Member';

  return {
    key: `member_post:${input.id}`,
    source: 'member_post',
    sourceId: input.id,
    contentType: 'member_post',
    status: 'published',
    title: '',
    summary: null,
    bodyPreview: previewText(input.body),
    publishedAt,
    editedAt,
    href: `/home#member-post-${input.id}`,
    coverUrl: coverFromMedia,
    authorLabel,
    sourceLabel: 'Member post',
    author: {
      label: authorLabel,
      kind: 'person',
      initials: authorInitials(authorLabel),
      avatarUrl: null,
    },
    media,
    audience: [{ type: 'all_members', organisationalUnitId: null }],
    surfaces: ['home'],
    engagementPolicy: MEMBER_POST_POLICY,
    engagement: {
      ...MEMBER_POST_ENGAGEMENT,
      ...input.engagement,
      showCounts: false,
    },
  };
}

export function mapAnnouncementToUnifiedPost(input: {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
  churchName?: string | null;
  churchLogoUrl?: string | null;
  audiences?: Array<{
    audienceType: string;
    organisationalUnitId: string | null;
  }>;
}): MemberFeedItem {
  const audience: MemberPostAudience[] =
    input.audiences && input.audiences.length > 0
      ? input.audiences.map((a) => ({
          type:
            a.audienceType === 'organisational_unit'
              ? 'organisational_unit'
              : a.audienceType === 'all_members'
                ? 'all_members'
                : 'unknown',
          organisationalUnitId: a.organisationalUnitId,
        }))
      : [{ type: 'all_members', organisationalUnitId: null }];

  const authorLabel = input.churchName ?? null;

  return {
    key: `announcement:${input.id}`,
    source: 'announcement',
    sourceId: input.id,
    contentType: 'announcement',
    status: 'published',
    title: input.title,
    summary: null,
    bodyPreview: previewText(input.body),
    publishedAt: input.publishedAt,
    href: `/announcements/${input.id}`,
    coverUrl: null,
    authorLabel,
    sourceLabel: 'announcement',
    author: {
      label: authorLabel,
      kind: 'church',
      initials: authorInitials(authorLabel),
      avatarUrl: input.churchLogoUrl ?? null,
    },
    media: [],
    audience,
    surfaces: ['home', 'notifications'],
    engagementPolicy: ANNOUNCEMENT_POLICY,
    engagement: EMPTY_ENGAGEMENT,
  };
}
