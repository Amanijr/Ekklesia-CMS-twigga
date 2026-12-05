import { z } from 'zod';
import {
  MEMBER_POST_AUDIENCE_TYPES,
  MEMBER_POST_DECLINE_REASONS,
  MEMBER_POST_MAX_BODY,
  MEMBER_POST_MAX_COMMENT,
  MEMBER_POST_MAX_MEDIA,
  MEMBER_POST_REACTION_CODES,
  MEMBER_POST_STATUSES,
} from './constants';

export const createMemberPostBodySchema = z
  .object({
    body: z.string().trim().min(1).max(MEMBER_POST_MAX_BODY),
    audienceType: z.enum(MEMBER_POST_AUDIENCE_TYPES).optional(),
    organisationalUnitId: z.guid().optional(),
    media: z
      .array(
        z
          .object({
            mediaAssetId: z.guid(),
            altText: z.string().trim().max(500).optional(),
            sortOrder: z.number().int().min(0).max(10).optional(),
          })
          .strict(),
      )
      .max(MEMBER_POST_MAX_MEDIA)
      .optional(),
  })
  .strict();
export type CreateMemberPostBody = z.infer<typeof createMemberPostBodySchema>;

export const updateMemberPostBodySchema = z
  .object({
    body: z.string().trim().min(1).max(MEMBER_POST_MAX_BODY).optional(),
    audienceType: z.enum(MEMBER_POST_AUDIENCE_TYPES).optional(),
    organisationalUnitId: z.guid().nullable().optional(),
    media: z
      .array(
        z
          .object({
            mediaAssetId: z.guid(),
            altText: z.string().trim().max(500).optional(),
            sortOrder: z.number().int().min(0).max(10).optional(),
          })
          .strict(),
      )
      .max(MEMBER_POST_MAX_MEDIA)
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpdateMemberPostBody = z.infer<typeof updateMemberPostBodySchema>;

export const setMemberPostReactionBodySchema = z
  .object({
    reactionCode: z.enum(MEMBER_POST_REACTION_CODES),
  })
  .strict();
export type SetMemberPostReactionBody = z.infer<
  typeof setMemberPostReactionBodySchema
>;

export const createMemberPostCommentBodySchema = z
  .object({
    body: z.string().trim().min(1).max(MEMBER_POST_MAX_COMMENT),
    parentId: z.guid().optional(),
  })
  .strict();
export type CreateMemberPostCommentBody = z.infer<
  typeof createMemberPostCommentBodySchema
>;

export const reportMemberPostBodySchema = z
  .object({
    reason: z.string().trim().min(1).max(500),
  })
  .strict();
export type ReportMemberPostBody = z.infer<typeof reportMemberPostBodySchema>;

export const declineMemberPostBodySchema = z
  .object({
    reasonCode: z.enum(MEMBER_POST_DECLINE_REASONS),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type DeclineMemberPostBody = z.infer<typeof declineMemberPostBodySchema>;

export const listMemberPostsQuerySchema = z
  .object({
    status: z.enum(MEMBER_POST_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict();
export type ListMemberPostsQuery = z.infer<typeof listMemberPostsQuerySchema>;

export const listMemberPostReportsQuerySchema = z
  .object({
    status: z.enum(['open', 'resolved', 'dismissed']).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListMemberPostReportsQuery = z.infer<
  typeof listMemberPostReportsQuerySchema
>;

export const updateMemberPostsSettingsBodySchema = z
  .object({
    enabled: z.boolean().optional(),
    audience: z.enum(MEMBER_POST_AUDIENCE_TYPES).optional(),
    dailyLimit: z.number().int().min(1).max(20).optional(),
    holdLinks: z.boolean().optional(),
    keywords: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpdateMemberPostsSettingsBody = z.infer<
  typeof updateMemberPostsSettingsBodySchema
>;

export const resolveMemberPostReportBodySchema = z
  .object({
    action: z.enum(['resolve', 'dismiss']),
    removePost: z.boolean().optional(),
  })
  .strict();
export type ResolveMemberPostReportBody = z.infer<
  typeof resolveMemberPostReportBodySchema
>;
