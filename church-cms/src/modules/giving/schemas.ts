import { z } from 'zod';

import {
  FINANCIAL_QUERY_CATEGORIES,
  FINANCIAL_QUERY_STATUSES,
} from './constants';

const money = z.number().int().positive().max(1_000_000_000_000);
const currency = z.enum(['TZS', 'USD', 'EUR']);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const listPrivateOfferingNotesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListPrivateOfferingNotesQuery = z.infer<
  typeof listPrivateOfferingNotesQuerySchema
>;

export const createPrivateOfferingNoteBodySchema = z
  .object({
    serviceDate: dateOnly,
    serviceLabel: z.string().trim().min(1).max(120).optional(),
    amountMinor: money,
    currency: currency.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreatePrivateOfferingNoteBody = z.infer<
  typeof createPrivateOfferingNoteBodySchema
>;

export const updatePrivateOfferingNoteBodySchema = z
  .object({
    serviceDate: dateOnly.optional(),
    serviceLabel: z.string().trim().min(1).max(120).nullable().optional(),
    amountMinor: money.optional(),
    currency: currency.optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, {
    message: 'At least one field is required',
  });
export type UpdatePrivateOfferingNoteBody = z.infer<
  typeof updatePrivateOfferingNoteBodySchema
>;

export const listMyFinancialQueriesQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListMyFinancialQueriesQuery = z.infer<
  typeof listMyFinancialQueriesQuerySchema
>;

export const createFinancialQueryBodySchema = z
  .object({
    category: z.enum(FINANCIAL_QUERY_CATEGORIES),
    message: z.string().trim().min(1).max(2000),
    subjectType: z
      .enum(['offering', 'partnership', 'partnership_contribution', 'statement', 'other'])
      .optional(),
    subjectId: z.guid().optional(),
  })
  .strict();
export type CreateFinancialQueryBody = z.infer<
  typeof createFinancialQueryBodySchema
>;

export const listFinanceFinancialQueriesQuerySchema = z
  .object({
    status: z.enum(FINANCIAL_QUERY_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListFinanceFinancialQueriesQuery = z.infer<
  typeof listFinanceFinancialQueriesQuerySchema
>;

export const decideFinancialQueryBodySchema = z
  .object({
    action: z.enum(['review', 'resolve', 'reject', 'close', 'reopen']),
    resolutionNote: z.string().trim().min(1).max(2000).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      (val.action === 'resolve' || val.action === 'reject') &&
      !val.resolutionNote
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['resolutionNote'],
        message: 'resolutionNote is required for resolve and reject',
      });
    }
  });
export type DecideFinancialQueryBody = z.infer<
  typeof decideFinancialQueryBodySchema
>;

export const statementPeriodQuerySchema = z
  .object({
    from: dateOnly,
    to: dateOnly,
  })
  .strict();
export type StatementPeriodQuery = z.infer<typeof statementPeriodQuerySchema>;

export const createGivingStatementBodySchema = z
  .object({
    from: dateOnly,
    to: dateOnly,
  })
  .strict();
export type CreateGivingStatementBody = z.infer<
  typeof createGivingStatementBodySchema
>;

export const listGivingStatementsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type ListGivingStatementsQuery = z.infer<
  typeof listGivingStatementsQuerySchema
>;
