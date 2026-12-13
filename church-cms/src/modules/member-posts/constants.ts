export const MEMBER_POST_STATUSES = [
  'pending',
  'published',
  'declined',
  'removed',
] as const;
export type MemberPostStatus = (typeof MEMBER_POST_STATUSES)[number];

export const MEMBER_POST_AUDIENCE_TYPES = [
  'my_ministries',
  'church',
] as const;
export type MemberPostAudienceType = (typeof MEMBER_POST_AUDIENCE_TYPES)[number];

export const MEMBER_POST_REACTION_CODES = [
  'like',
  'amen',
  'encouraging',
  'inspired',
  'thankful',
] as const;
export type MemberPostReactionCode = (typeof MEMBER_POST_REACTION_CODES)[number];

export const MEMBER_POST_COMMENT_STATUSES = [
  'visible',
  'hidden',
  'removed',
] as const;

export const MEMBER_POST_REPORT_STATUSES = [
  'open',
  'resolved',
  'dismissed',
] as const;

export const MEMBER_POST_MAX_MEDIA = 4;
export const MEMBER_POST_MAX_BODY = 2000;
export const MEMBER_POST_MAX_COMMENT = 1000;

export const MEMBER_POST_DECLINE_REASONS = [
  'off_topic',
  'needs_edit',
  'policy',
  'other',
] as const;
export type MemberPostDeclineReason = (typeof MEMBER_POST_DECLINE_REASONS)[number];
