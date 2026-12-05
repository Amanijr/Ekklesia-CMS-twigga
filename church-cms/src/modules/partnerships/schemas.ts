import { z } from 'zod';
import {
  CONTRIBUTION_STATUSES,
  PARTNERSHIP_FREQUENCIES,
  PARTNERSHIP_PAYMENT_METHODS,
  PARTNERSHIP_STATUSES,
} from './constants';

const money = z.number().int().positive();

export const createPartnershipBodySchema = z
  .object({
    organisationalUnitId: z.guid(),
    amountMinor: money,
    currency: z.enum(['TZS', 'USD', 'EUR']).optional(),
    frequency: z.enum(PARTNERSHIP_FREQUENCIES),
    customIntervalDays: z.number().int().min(1).max(366).optional(),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    fundId: z.guid().optional(),
    paymentPreference: z.enum(PARTNERSHIP_PAYMENT_METHODS).optional(),
    memberNote: z.string().trim().max(1000).optional(),
    /** Finance-only: attribute to another person. Members omit (self). */
    personId: z.guid().optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    if (b.frequency === 'custom' && !b.customIntervalDays) {
      ctx.addIssue({
        code: 'custom',
        path: ['customIntervalDays'],
        message: 'customIntervalDays is required when frequency is custom',
      });
    }
    if (b.endsOn && b.endsOn < b.startsOn) {
      ctx.addIssue({
        code: 'custom',
        path: ['endsOn'],
        message: 'endsOn must be on or after startsOn',
      });
    }
  });
export type CreatePartnershipBody = z.infer<typeof createPartnershipBodySchema>;

export const decidePartnershipBodySchema = z
  .object({
    action: z.enum(['approve', 'reject']),
    note: z.string().trim().min(1).max(1000).optional(),
    fundId: z.guid().optional(),
  })
  .strict();
export type DecidePartnershipBody = z.infer<typeof decidePartnershipBodySchema>;

export const listPartnershipsQuerySchema = z
  .object({
    status: z.enum(PARTNERSHIP_STATUSES).optional(),
    organisationalUnitId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPartnershipsQuery = z.infer<typeof listPartnershipsQuerySchema>;

export const recordContributionBodySchema = z
  .object({
    amountMinor: money,
    currency: z.enum(['TZS', 'USD', 'EUR']).optional(),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    paymentMethod: z.enum(PARTNERSHIP_PAYMENT_METHODS).optional(),
    reference: z.string().trim().max(120).optional(),
    note: z.string().trim().max(1000).optional(),
    dueItemId: z.guid().optional(),
  })
  .strict();
export type RecordContributionBody = z.infer<typeof recordContributionBodySchema>;

export const updatePartnershipStatusBodySchema = z
  .object({
    status: z.enum(['active', 'paused', 'ended']),
  })
  .strict();
export type UpdatePartnershipStatusBody = z.infer<
  typeof updatePartnershipStatusBodySchema
>;

export const listDueItemsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();
export type ListDueItemsQuery = z.infer<typeof listDueItemsQuerySchema>;

export const decideContributionBodySchema = z
  .object({
    action: z.enum(['verify', 'reject']),
    reason: z.string().trim().min(1).max(500).optional(),
    /** Optional CoA overrides when category / FA defaults are missing. */
    incomeAccountId: z.guid().optional(),
    depositAccountId: z.guid().optional(),
    /** Explicit due-item allocation; otherwise earliest open/partial is used. */
    dueItemId: z.guid().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.action === 'reject' && !val.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'reason is required when rejecting',
      });
    }
  });
export type DecideContributionBody = z.infer<typeof decideContributionBodySchema>;

export const listContributionsQuerySchema = z
  .object({
    status: z.enum(CONTRIBUTION_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListContributionsQuery = z.infer<typeof listContributionsQuerySchema>;

export const ministryAggregateQuerySchema = z
  .object({
    organisationalUnitId: z.guid(),
  })
  .strict();
export type MinistryAggregateQuery = z.infer<typeof ministryAggregateQuerySchema>;
