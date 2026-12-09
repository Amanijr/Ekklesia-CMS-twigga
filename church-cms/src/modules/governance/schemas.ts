import { z } from 'zod';
import {
  APPROVAL_ACTIONS,
  APPROVAL_STATUSES,
  BUDGET_PERIOD_KINDS,
  DELEGATION_STATUSES,
  EXPENSE_STATUSES,
  IMPLEMENTED_REPORT_IDS,
  MINUTES_STATUSES,
} from './constants';

export const createExpenseBodySchema = z
  .object({
    amountMinor: z.number().int().positive(),
    currency: z.enum(['TZS', 'USD']).optional(),
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    purpose: z.string().trim().min(1).max(1000),
    organisationalUnitId: z.guid().optional(),
    accountId: z.guid().optional(),
    paymentAccountId: z.guid().optional(),
    fundId: z.guid().optional(),
    /** Optional link to a church project (expenditure still uses expense approval). */
    projectId: z.guid().optional(),
    supplierId: z.guid().optional(),
    /** Member reimbursement — person being repaid. */
    reimbursementPersonId: z.guid().optional(),
    attachmentMediaId: z.guid().optional(),
    isRecurring: z.boolean().optional(),
    /** Optional expense category — resolves accountId / fundId when omitted. */
    categoryId: z.guid().optional(),
    /** Optional financial account — resolves paymentAccountId when omitted. */
    financialAccountId: z.guid().optional(),
  })
  .strict();
export type CreateExpenseBody = z.infer<typeof createExpenseBodySchema>;

export const updateExpenseBodySchema = z
  .object({
    amountMinor: z.number().int().positive().optional(),
    currency: z.enum(['TZS', 'USD']).optional(),
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    purpose: z.string().trim().min(1).max(1000).optional(),
    organisationalUnitId: z.guid().nullable().optional(),
    accountId: z.guid().nullable().optional(),
    paymentAccountId: z.guid().nullable().optional(),
    fundId: z.guid().nullable().optional(),
    projectId: z.guid().nullable().optional(),
    supplierId: z.guid().nullable().optional(),
    reimbursementPersonId: z.guid().nullable().optional(),
    attachmentMediaId: z.guid().nullable().optional(),
    isRecurring: z.boolean().optional(),
    categoryId: z.guid().nullable().optional(),
    financialAccountId: z.guid().nullable().optional(),
  })
  .strict();
export type UpdateExpenseBody = z.infer<typeof updateExpenseBodySchema>;

export const submitApprovalBodySchema = z
  .object({
    submissionNote: z.string().trim().max(1000).optional(),
    attachmentMediaId: z.guid().optional(),
  })
  .strict();
export type SubmitApprovalBody = z.infer<typeof submitApprovalBodySchema>;

export const cancelApprovalBodySchema = z
  .object({
    note: z.string().trim().max(1000).optional(),
  })
  .strict();
export type CancelApprovalBody = z.infer<typeof cancelApprovalBodySchema>;

export const payExpenseBodySchema = z
  .object({
    paymentMethod: z
      .enum(['cash', 'bank_transfer', 'mobile_money', 'cheque', 'other'])
      .optional(),
    paymentReference: z.string().trim().max(120).optional(),
    /** Override paying FA at pay time (resolves paymentAccountId). */
    financialAccountId: z.guid().optional(),
    /** Optional payment receipt / bank transfer voucher media asset. */
    paymentAttachmentMediaId: z.guid().optional(),
  })
  .strict();
export type PayExpenseBody = z.infer<typeof payExpenseBodySchema>;

export const listExpensesQuerySchema = z
  .object({
    status: z.enum(EXPENSE_STATUSES).optional(),
    organisationalUnitId: z.guid().optional(),
    projectId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;

export const listApprovalsQuerySchema = z
  .object({
    status: z
      .enum([...APPROVAL_STATUSES, 'all'] as const)
      .optional()
      .default('pending'),
    mine: z.coerce.boolean().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListApprovalsQuery = z.infer<typeof listApprovalsQuerySchema>;

export const decideApprovalBodySchema = z
  .object({
    action: z.enum(APPROVAL_ACTIONS),
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export type DecideApprovalBody = z.infer<typeof decideApprovalBodySchema>;

export const createDelegationBodySchema = z
  .object({
    delegateUserId: z.guid(),
    grants: z.array(z.string().min(1).max(80)).min(1).max(50),
    effectiveFrom: z.string().datetime(),
    effectiveTo: z.string().datetime().optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();
export type CreateDelegationBody = z.infer<typeof createDelegationBodySchema>;

export const listDelegationsQuerySchema = z
  .object({
    status: z.enum(DELEGATION_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListDelegationsQuery = z.infer<typeof listDelegationsQuerySchema>;

export const reportQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    unitId: z.guid().optional(),
    accountId: z.guid().optional(),
    projectId: z.guid().optional(),
    /** As-of date for statement of financial position (defaults to `to`). */
    asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const reportIdSchema = z.enum(IMPLEMENTED_REPORT_IDS);

export const createBudgetBodySchema = z
  .object({
    financialYearId: z.guid(),
    name: z.string().trim().min(1).max(200),
    periodKind: z.enum(BUDGET_PERIOD_KINDS),
    periodKey: z.string().trim().min(1).max(32),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    fundId: z.guid().optional(),
    organisationalUnitId: z.guid().optional(),
    lines: z
      .array(
        z
          .object({
            accountId: z.guid(),
            amountMinor: z.number().int().nonnegative(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();
export type CreateBudgetBody = z.infer<typeof createBudgetBodySchema>;

export const createAppointmentRequestBodySchema = z
  .object({
    positionId: z.guid(),
    personId: z.guid(),
    organisationalUnitId: z.guid().optional(),
    reason: z.string().trim().min(1).max(1000).optional(),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();
export type CreateAppointmentRequestBody = z.infer<
  typeof createAppointmentRequestBodySchema
>;

export const decideAppointmentRequestBodySchema = z
  .object({
    action: z.enum(APPROVAL_ACTIONS),
    note: z.string().trim().min(1).max(1000).optional(),
    effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    appointmentKind: z.enum(['substantive', 'acting']).optional(),
  })
  .strict();
export type DecideAppointmentRequestBody = z.infer<
  typeof decideAppointmentRequestBodySchema
>;

export const createMeetingMinutesBodySchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    body: z.string().trim().min(1).max(50_000),
    organisationalUnitId: z.guid().optional(),
    attendees: z.array(z.union([z.guid(), z.string().min(1).max(200)])).max(500).optional(),
    status: z.enum(MINUTES_STATUSES).optional(),
  })
  .strict();
export type CreateMeetingMinutesBody = z.infer<typeof createMeetingMinutesBodySchema>;

export const createSavedReportBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    reportId: z.enum(IMPLEMENTED_REPORT_IDS),
    filters: z
      .object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        unitId: z.guid().optional(),
        accountId: z.guid().optional(),
        projectId: z.guid().optional(),
        asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type CreateSavedReportBody = z.infer<typeof createSavedReportBodySchema>;
