import { z } from 'zod';
import {
  PASTORAL_AUDIENCE_TYPES,
  PASTORAL_BODY_FORMATS,
  PASTORAL_CONTENT_STATUSES,
  PASTORAL_CONTENT_TYPES,
  PASTORAL_MEDIA_ROLES,
  PASTORAL_SOURCE_KINDS,
} from './constants';
import { TEXT_POST_BACKGROUND_IDS } from './text-post-backgrounds';

const stringList = z.array(z.string().trim().min(1).max(2000)).max(50);

const translationFieldsSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    summary: z.string().trim().max(1000).optional(),
    body: z.string().trim().max(100_000).optional(),
    verseText: z.string().trim().max(5000).optional(),
    prayerPoints: stringList.optional(),
    reflectionQuestions: stringList.optional(),
  })
  .strict();

export const pastoralAudienceBodySchema = z
  .object({
    audienceType: z.enum(PASTORAL_AUDIENCE_TYPES),
    organisationalUnitId: z.guid().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.audienceType === 'organisational_unit' && !val.organisationalUnitId) {
      ctx.addIssue({
        code: 'custom',
        message: 'organisationalUnitId is required for organisational_unit audience',
        path: ['organisationalUnitId'],
      });
    }
  });

export const createPastoralContentBodySchema = z
  .object({
    contentType: z.enum(PASTORAL_CONTENT_TYPES),
    title: z.string().trim().min(1).max(200),
    summary: z.string().trim().max(1000).optional(),
    body: z.string().trim().max(100_000).optional(),
    bodyFormat: z.enum(PASTORAL_BODY_FORMATS).optional(),
    scriptureReferences: stringList.optional(),
    reflectionQuestions: stringList.optional(),
    prayerPoints: stringList.optional(),
    verseText: z.string().trim().max(5000).optional(),
    bibleTranslation: z.string().trim().max(80).optional(),
    speakerName: z.string().trim().max(200).optional(),
    sermonDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    authorLabel: z.string().trim().max(200).optional(),
    estimatedReadMinutes: z.number().int().min(1).max(600).optional(),
    durationSeconds: z.number().int().min(1).max(86_400).optional(),
    coverMediaId: z.guid().optional(),
    /** Solid text-post background; null clears. Ignored when media is present. */
    textBackgroundId: z
      .union([z.enum(TEXT_POST_BACKGROUND_IDS), z.null()])
      .optional(),
    categoryId: z.guid().optional(),
    seriesId: z.guid().optional(),
    organisationalUnitId: z.guid().optional(),
    authoringUnitId: z.guid().nullable().optional(),
    eventId: z.guid().nullable().optional(),
    venueId: z.guid().nullable().optional(),
    shareEnabled: z.boolean().optional(),
    primaryLanguage: z.enum(['en', 'sw']).optional(),
    ministryTagIds: z.array(z.guid()).max(20).optional(),
    translations: z
      .object({
        sw: translationFieldsSchema.optional(),
      })
      .strict()
      .optional(),
    sourceKind: z.enum(PASTORAL_SOURCE_KINDS).optional(),
    showInHome: z.boolean().optional(),
    showInSpiritualGrowth: z.boolean().optional(),
    reactionsEnabled: z.boolean().optional(),
    commentsEnabled: z.boolean().optional(),
    repliesEnabled: z.boolean().optional(),
    audiences: z.array(pastoralAudienceBodySchema).min(1).max(20).optional(),
    media: z
      .array(
        z
          .object({
            mediaAssetId: z.guid().optional(),
            role: z.enum(PASTORAL_MEDIA_ROLES).optional(),
            sortOrder: z.number().int().min(0).max(999).optional(),
            altText: z.string().trim().max(500).optional(),
            aspect: z.enum(['16:9', '4:5', '1:1']).optional(),
            focal: z
              .object({
                x: z.number().min(0).max(1),
                y: z.number().min(0).max(1),
              })
              .strict()
              .optional(),
            posterMediaAssetId: z.guid().optional(),
            durationSeconds: z.number().int().min(1).max(14_400).optional(),
            external: z
              .object({
                url: z.string().trim().url().max(2000),
              })
              .strict()
              .optional(),
          })
          .strict()
          .superRefine((val, ctx) => {
            if (!val.mediaAssetId && !val.external) {
              ctx.addIssue({
                code: 'custom',
                message: 'mediaAssetId or external.url is required',
                path: ['mediaAssetId'],
              });
            }
            if (val.external && val.role && val.role !== 'video') {
              ctx.addIssue({
                code: 'custom',
                message: 'external video requires role video',
                path: ['role'],
              });
            }
          }),
      )
      .max(10)
      .optional(),
  })
  .strict();
export type CreatePastoralContentBody = z.infer<
  typeof createPastoralContentBodySchema
>;

export const updatePastoralContentBodySchema = createPastoralContentBodySchema
  .partial()
  .omit({ contentType: true })
  .extend({
    contentType: z.enum(PASTORAL_CONTENT_TYPES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpdatePastoralContentBody = z.infer<
  typeof updatePastoralContentBodySchema
>;

const pastoralStatusEnum = z.enum(PASTORAL_CONTENT_STATUSES);

export const listPastoralContentsQuerySchema = z
  .object({
    /** Comma-separated statuses (e.g. draft,rejected) or a single status. */
    status: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((raw) => {
        if (!raw) return undefined;
        const parts = raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return parts.length ? parts : undefined;
      })
      .pipe(z.array(pastoralStatusEnum).max(20).optional()),
    contentType: z.enum(PASTORAL_CONTENT_TYPES).optional(),
    seriesId: z.guid().optional(),
    authoringUnitId: z.guid().optional(),
    q: z.string().trim().max(200).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    cursor: z.string().trim().min(1).max(500).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPastoralContentsQuery = z.infer<
  typeof listPastoralContentsQuerySchema
>;

/** Same payload as draft update; risky fields yield 409 requires_approval. */
export const liveEditPastoralContentBodySchema = updatePastoralContentBodySchema;
export type LiveEditPastoralContentBody = z.infer<
  typeof liveEditPastoralContentBodySchema
>;

export const rejectPastoralContentBodySchema = z
  .object({
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export type RejectPastoralContentBody = z.infer<
  typeof rejectPastoralContentBodySchema
>;

export const schedulePastoralContentBodySchema = z
  .object({
    scheduledPublishAt: z.string().datetime({ offset: true }),
  })
  .strict()
  .superRefine((val, ctx) => {
    const when = new Date(val.scheduledPublishAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        message: 'scheduledPublishAt must be a future timestamp',
        path: ['scheduledPublishAt'],
      });
    }
  });
export type SchedulePastoralContentBody = z.infer<
  typeof schedulePastoralContentBodySchema
>;

export const listPastoralMediaQuerySchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPastoralMediaQuery = z.infer<typeof listPastoralMediaQuerySchema>;

export const createDraftsFromUploadsBodySchema = z
  .object({
    items: z
      .array(
        z
          .object({
            mediaAssetId: z.guid(),
            posterMediaAssetId: z.guid().optional(),
            durationSeconds: z.number().int().min(1).max(14_400).optional(),
            title: z.string().trim().min(1).max(200).optional(),
            contentType: z.enum(PASTORAL_CONTENT_TYPES).optional(),
            summary: z.string().trim().max(1000).optional(),
            showInHome: z.boolean().optional(),
            showInSpiritualGrowth: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
export type CreateDraftsFromUploadsBody = z.infer<
  typeof createDraftsFromUploadsBodySchema
>;

export const createPastoralUploadSessionBodySchema = z
  .object({
    fileName: z.string().trim().min(1).max(500),
    contentType: z.string().trim().min(1).max(200),
    totalBytes: z.number().int().positive(),
  })
  .strict();
export type CreatePastoralUploadSessionBody = z.infer<
  typeof createPastoralUploadSessionBodySchema
>;

export const completePastoralUploadSessionBodySchema = z
  .object({
    durationSeconds: z.number().int().min(1).max(14_400).optional(),
  })
  .strict();
export type CompletePastoralUploadSessionBody = z.infer<
  typeof completePastoralUploadSessionBodySchema
>;

const templateTranslationFieldsSchema = z
  .object({
    title: z.string().trim().max(200).optional(),
    summary: z.string().trim().max(1000).optional(),
    body: z.string().trim().max(100_000).optional(),
    verseText: z.string().trim().max(5000).optional(),
    prayerPoints: stringList.optional(),
    reflectionQuestions: stringList.optional(),
  })
  .strict();

/** Church template payload: create fields minus audience/event/venue/authoring. */
export const pastoralTemplatePayloadSchema = createPastoralContentBodySchema
  .omit({
    audiences: true,
    eventId: true,
    venueId: true,
    authoringUnitId: true,
    organisationalUnitId: true,
    ministryTagIds: true,
  })
  .extend({
    translations: z
      .object({
        sw: templateTranslationFieldsSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type PastoralTemplatePayload = z.infer<
  typeof pastoralTemplatePayloadSchema
>;

export const createPastoralTemplateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    contentType: z.enum(PASTORAL_CONTENT_TYPES),
    payload: pastoralTemplatePayloadSchema,
  })
  .strict();
export type CreatePastoralTemplateBody = z.infer<
  typeof createPastoralTemplateBodySchema
>;

export const updatePastoralTemplateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    contentType: z.enum(PASTORAL_CONTENT_TYPES).optional(),
    payload: pastoralTemplatePayloadSchema.optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpdatePastoralTemplateBody = z.infer<
  typeof updatePastoralTemplateBodySchema
>;

export const listPastoralTemplatesQuerySchema = z
  .object({
    includeArchived: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPastoralTemplatesQuery = z.infer<
  typeof listPastoralTemplatesQuerySchema
>;

export const saveAsPastoralTemplateBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    contentId: z.guid().optional(),
    payload: pastoralTemplatePayloadSchema.optional(),
  })
  .strict()
  .refine((v) => Boolean(v.contentId || v.payload), {
    message: 'contentId or payload is required',
  });
export type SaveAsPastoralTemplateBody = z.infer<
  typeof saveAsPastoralTemplateBodySchema
>;

export const recordPastoralShareEventBodySchema = z
  .object({
    channel: z.enum(['copy_link', 'whatsapp', 'native']),
  })
  .strict();
export type RecordPastoralShareEventBody = z.infer<
  typeof recordPastoralShareEventBodySchema
>;
