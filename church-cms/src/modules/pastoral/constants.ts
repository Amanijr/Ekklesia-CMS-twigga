/** Pastoral content types supported in the studio. */
export const PASTORAL_CONTENT_TYPES = [
  'devotional',
  'bible_verse',
  'sermon',
  'pastoral_message',
  'prayer_resource',
  'bible_study',
  'devotional_programme',
  'announcement',
  'ministry_publication',
] as const;
export type PastoralContentType = (typeof PASTORAL_CONTENT_TYPES)[number];

/**
 * Editorial / publication lifecycle for pastoral content.
 * Scheduling and publish enforcement land in Phase 4; statuses are reserved now.
 */
export const PASTORAL_CONTENT_STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'scheduled',
  'published',
  'unpublished',
  'archived',
] as const;
export type PastoralContentStatus = (typeof PASTORAL_CONTENT_STATUSES)[number];

export const PASTORAL_SOURCE_KINDS = ['native', 'upload'] as const;
export type PastoralSourceKind = (typeof PASTORAL_SOURCE_KINDS)[number];

export const PASTORAL_BODY_FORMATS = ['plain', 'markdown', 'html'] as const;
export type PastoralBodyFormat = (typeof PASTORAL_BODY_FORMATS)[number];

export const PASTORAL_AUDIENCE_TYPES = [
  'all_members',
  'organisational_unit',
] as const;
export type PastoralAudienceType = (typeof PASTORAL_AUDIENCE_TYPES)[number];

export const PASTORAL_MEDIA_ROLES = [
  'cover',
  'primary',
  'attachment',
  'thumbnail',
  'audio',
  'video',
  'document',
  'transcript',
] as const;
export type PastoralMediaRole = (typeof PASTORAL_MEDIA_ROLES)[number];

/** Statuses that staff may edit without live-edit (draft workflow). */
export const PASTORAL_EDITABLE_STATUSES = [
  'draft',
  'rejected',
  'unpublished',
] as const satisfies readonly PastoralContentStatus[];

export function isPastoralEditableStatus(
  status: string,
): status is (typeof PASTORAL_EDITABLE_STATUSES)[number] {
  return (PASTORAL_EDITABLE_STATUSES as readonly string[]).includes(status);
}

/** Restrained member reactions on published pastoral content. */
export const PASTORAL_REACTION_CODES = [
  'like',
  'amen',
  'encouraging',
  'inspired',
  'thankful',
] as const;
export type PastoralReactionCode = (typeof PASTORAL_REACTION_CODES)[number];

export const PASTORAL_COMMENT_STATUSES = [
  'visible',
  'hidden',
  'removed',
] as const;
export type PastoralCommentStatus = (typeof PASTORAL_COMMENT_STATUSES)[number];

export const PASTORAL_REPORT_STATUSES = [
  'open',
  'resolved',
  'dismissed',
] as const;
export type PastoralReportStatus = (typeof PASTORAL_REPORT_STATUSES)[number];

export const PASTORAL_SERIES_STATUSES = [
  'draft',
  'published',
  'archived',
] as const;
export type PastoralSeriesStatus = (typeof PASTORAL_SERIES_STATUSES)[number];

export const PASTORAL_SHARE_CHANNELS = [
  'copy_link',
  'whatsapp',
  'native',
] as const;
export type PastoralShareChannel = (typeof PASTORAL_SHARE_CHANNELS)[number];

export const PASTORAL_ENROLMENT_STATUSES = [
  'enrolled',
  'in_progress',
  'completed',
  'withdrawn',
] as const;
export type PastoralEnrolmentStatus = (typeof PASTORAL_ENROLMENT_STATUSES)[number];
