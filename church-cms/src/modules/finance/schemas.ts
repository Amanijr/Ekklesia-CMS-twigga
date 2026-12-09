import { z } from 'zod';
import {
  ACCOUNT_TYPES,
  JOURNAL_STATUSES,
  ACTIVE_STATUSES,
  CURRENCIES,
  FINANCE_CATEGORY_KINDS,
  FINANCIAL_ACCOUNT_KINDS,
  FUND_TYPES,
  ACCOUNT_RECONCILIATION_STATUSES,
  ACCOUNT_TRANSFER_STATUSES,
  OFFERING_PAYMENT_METHODS,
  OFFERING_STATUSES,
  PERIOD_STATUSES,
  PROJECT_ASSIGNMENT_STATUSES,
  PROJECT_COMMITMENT_STATUSES,
  PROJECT_CONTRIBUTION_POLICIES,
  PROJECT_STATUSES,
} from './constants';

const money = z.number().int().positive();
const nonNegMoney = z.number().int().min(0);
const codePattern = z.string().trim().min(1).max(50).regex(/^[A-Z0-9_]+$/);

export const createFundBodySchema = z.object({
  code: codePattern,
  name: z.string().trim().min(1).max(200),
  fundType: z.enum(FUND_TYPES).optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict();
export type CreateFundBody = z.infer<typeof createFundBodySchema>;

export const updateFundBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  fundType: z.enum(FUND_TYPES).optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, { message: 'At least one field required' });
export type UpdateFundBody = z.infer<typeof updateFundBodySchema>;

export const createAccountBodySchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(200),
  accountType: z.enum(ACCOUNT_TYPES),
  parentId: z.guid().optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict();
export type CreateAccountBody = z.infer<typeof createAccountBodySchema>;

export const updateAccountBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  parentId: z.guid().nullable().optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, { message: 'At least one field required' });
export type UpdateAccountBody = z.infer<typeof updateAccountBodySchema>;

export const createFinancialAccountBodySchema = z.object({
  code: codePattern,
  name: z.string().trim().min(1).max(200),
  kind: z.enum(FINANCIAL_ACCOUNT_KINDS),
  ledgerAccountId: z.guid(),
  currency: z.enum(CURRENCIES).optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict();
export type CreateFinancialAccountBody = z.infer<typeof createFinancialAccountBodySchema>;

export const updateFinancialAccountBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  kind: z.enum(FINANCIAL_ACCOUNT_KINDS).optional(),
  ledgerAccountId: z.guid().optional(),
  currency: z.enum(CURRENCIES).optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, { message: 'At least one field required' });
export type UpdateFinancialAccountBody = z.infer<typeof updateFinancialAccountBodySchema>;

export const createFinanceCategoryBodySchema = z.object({
  kind: z.enum(FINANCE_CATEGORY_KINDS),
  code: codePattern,
  name: z.string().trim().min(1).max(200),
  defaultAccountId: z.guid(),
  defaultFundId: z.guid().optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict();
export type CreateFinanceCategoryBody = z.infer<typeof createFinanceCategoryBodySchema>;

export const updateFinanceCategoryBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  defaultAccountId: z.guid().optional(),
  defaultFundId: z.guid().nullable().optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, { message: 'At least one field required' });
export type UpdateFinanceCategoryBody = z.infer<typeof updateFinanceCategoryBodySchema>;

export const listFinanceCategoriesQuerySchema = z.object({
  kind: z.enum(FINANCE_CATEGORY_KINDS).optional(),
  status: z.enum(ACTIVE_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
}).strict();
export type ListFinanceCategoriesQuery = z.infer<typeof listFinanceCategoriesQuerySchema>;

export const listFinancialAccountsQuerySchema = z.object({
  status: z.enum(ACTIVE_STATUSES).optional(),
  kind: z.enum(FINANCIAL_ACCOUNT_KINDS).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
}).strict();
export type ListFinancialAccountsQuery = z.infer<typeof listFinancialAccountsQuerySchema>;

export const financeOverviewQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();
export type FinanceOverviewQuery = z.infer<typeof financeOverviewQuerySchema>;

export const createFinancialYearBodySchema = z.object({
  label: z.string().trim().min(1).max(50),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(PERIOD_STATUSES).optional(),
}).strict();
export type CreateFinancialYearBody = z.infer<typeof createFinancialYearBodySchema>;

export const createOfferingBodySchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amountMinor: money,
  currency: z.enum(CURRENCIES).optional(),
  fundId: z.guid().optional(),
  incomeAccountId: z.guid().optional(),
  depositAccountId: z.guid().optional(),
  /** Optional income category — resolves incomeAccountId / fundId when omitted. */
  categoryId: z.guid().optional(),
  /** Optional financial account — resolves depositAccountId when omitted. */
  financialAccountId: z.guid().optional(),
  paymentMethod: z.enum(OFFERING_PAYMENT_METHODS).optional(),
  reference: z.string().trim().max(120).optional(),
  /** Optional giver attribution (tithe). Redacted on list unless people:read_restricted. */
  personId: z.guid().optional(),
  note: z.string().trim().max(500).optional(),
  /** Supporting count sheet, deposit slip, or MoMo screenshot media asset. */
  attachmentMediaId: z.guid().optional(),
  /**
   * @deprecated Phase 2 requires recorded → verified → posted.
   * Instant post is rejected by the service.
   */
  post: z.boolean().optional(),
}).strict();
export type CreateOfferingBody = z.infer<typeof createOfferingBodySchema>;

export const updateOfferingBodySchema = z
  .object({
    serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    amountMinor: money.optional(),
    currency: z.enum(CURRENCIES).optional(),
    fundId: z.guid().nullable().optional(),
    incomeAccountId: z.guid().nullable().optional(),
    depositAccountId: z.guid().nullable().optional(),
    categoryId: z.guid().nullable().optional(),
    financialAccountId: z.guid().nullable().optional(),
    paymentMethod: z.enum(OFFERING_PAYMENT_METHODS).nullable().optional(),
    reference: z.string().trim().max(120).nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
    attachmentMediaId: z.guid().nullable().optional(),
  })
  .strict();
export type UpdateOfferingBody = z.infer<typeof updateOfferingBodySchema>;

export const verifyOfferingBodySchema = z
  .object({
    note: z.string().trim().min(1).max(500).optional(),
  })
  .strict();
export type VerifyOfferingBody = z.infer<typeof verifyOfferingBodySchema>;

export const listOfferingsQuerySchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(OFFERING_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict();
export type ListOfferingsQuery = z.infer<typeof listOfferingsQuerySchema>;

export const offeringSummaryQuerySchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict();
export type OfferingSummaryQuery = z.infer<typeof offeringSummaryQuerySchema>;

export const rejectOfferingBodySchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
}).strict();
export type RejectOfferingBody = z.infer<typeof rejectOfferingBodySchema>;

export const listMyGiftsQuerySchema = z
  .object({
    /** Filter attributed gifts: tithe category vs other vs all. */
    kind: z.enum(['all', 'tithe', 'other']).default('all'),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListMyGiftsQuery = z.infer<typeof listMyGiftsQuerySchema>;

export const createPledgeBodySchema = z.object({
  amountMinor: money,
  currency: z.enum(CURRENCIES).optional(),
  personId: z.guid().optional(),
  householdId: z.guid().optional(),
  fundId: z.guid().optional(),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strict();
export type CreatePledgeBody = z.infer<typeof createPledgeBodySchema>;

export const createPledgeFollowUpBodySchema = z.object({
  note: z.string().trim().min(1).max(1000),
}).strict();
export type CreatePledgeFollowUpBody = z.infer<typeof createPledgeFollowUpBodySchema>;

export const createPledgeApplicationBodySchema = z
  .object({
    journalId: z.guid(),
    amountMinor: money,
  })
  .strict();
export type CreatePledgeApplicationBody = z.infer<
  typeof createPledgeApplicationBodySchema
>;

export const listUnpaidPledgesQuerySchema = z
  .object({
    asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListUnpaidPledgesQuery = z.infer<typeof listUnpaidPledgesQuerySchema>;

export const journalLineBodySchema = z.object({
  accountId: z.guid(),
  fundId: z.guid().optional(),
  debitMinor: nonNegMoney.default(0),
  creditMinor: nonNegMoney.default(0),
  currency: z.enum(CURRENCIES).optional(),
  memo: z.string().trim().max(300).optional(),
}).strict();

export const createJournalBodySchema = z.object({
  financialYearId: z.guid(),
  entryNumber: z.string().trim().min(1).max(50),
  journalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  memo: z.string().trim().max(500).optional(),
  paymentMethod: z.string().trim().max(50).optional(),
  lines: z.array(journalLineBodySchema).min(2).max(100),
}).strict();
export type CreateJournalBody = z.infer<typeof createJournalBodySchema>;

export const listJournalsQuerySchema = z
  .object({
    status: z.enum(JOURNAL_STATUSES).optional(),
    financialYearId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListJournalsQuery = z.infer<typeof listJournalsQuerySchema>;

export const createAccountTransferBodySchema = z
  .object({
    fromFinancialAccountId: z.guid(),
    toFinancialAccountId: z.guid(),
    amountMinor: money,
    currency: z.enum(CURRENCIES).optional(),
    transferDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    memo: z.string().trim().max(500).optional(),
    reference: z.string().trim().max(100).optional(),
  })
  .strict()
  .refine((b) => b.fromFinancialAccountId !== b.toFinancialAccountId, {
    message: 'from and to financial accounts must differ',
    path: ['toFinancialAccountId'],
  });
export type CreateAccountTransferBody = z.infer<typeof createAccountTransferBodySchema>;

export const listAccountTransfersQuerySchema = z
  .object({
    status: z.enum(ACCOUNT_TRANSFER_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListAccountTransfersQuery = z.infer<typeof listAccountTransfersQuerySchema>;

export const createAccountReconciliationBodySchema = z
  .object({
    financialAccountId: z.guid(),
    statementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    statementBalanceMinor: z.number().int(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreateAccountReconciliationBody = z.infer<
  typeof createAccountReconciliationBodySchema
>;

export const listAccountReconciliationsQuerySchema = z
  .object({
    financialAccountId: z.guid().optional(),
    status: z.enum(ACCOUNT_RECONCILIATION_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListAccountReconciliationsQuery = z.infer<
  typeof listAccountReconciliationsQuerySchema
>;

export const setReconciliationClearsBodySchema = z
  .object({
    journalLineIds: z.array(z.guid()).max(500),
  })
  .strict();
export type SetReconciliationClearsBody = z.infer<
  typeof setReconciliationClearsBodySchema
>;

const projectCodePattern = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[A-Z0-9_-]+$/);

const projectMediaIdsSchema = z.array(z.guid()).max(12);

export const createProjectBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    code: projectCodePattern.optional(),
    description: z.string().trim().max(5000).optional(),
    purpose: z.string().trim().max(5000).optional(),
    organisationalUnitId: z.guid().optional(),
    fundId: z.guid().optional(),
    budgetId: z.guid().optional(),
    ownerPersonId: z.guid().optional(),
    contributionPolicy: z.enum(PROJECT_CONTRIBUTION_POLICIES).optional(),
    targetAmountMinor: z.number().int().positive().optional(),
    currency: z.enum(CURRENCIES).optional(),
    status: z.enum(['draft', 'active']).optional(),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    /** Gallery images members see on the project. */
    mediaIds: projectMediaIdsSchema.optional(),
  })
  .strict();
export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;

export const updateProjectBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    code: projectCodePattern.optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    purpose: z.string().trim().max(5000).nullable().optional(),
    organisationalUnitId: z.guid().nullable().optional(),
    fundId: z.guid().nullable().optional(),
    budgetId: z.guid().nullable().optional(),
    ownerPersonId: z.guid().nullable().optional(),
    contributionPolicy: z.enum(PROJECT_CONTRIBUTION_POLICIES).optional(),
    targetAmountMinor: z.number().int().positive().nullable().optional(),
    currency: z.enum(CURRENCIES).optional(),
    /** Lifecycle transitions use submit/publish/close endpoints — not silent status=closed. */
    status: z.enum(['draft', 'active']).optional(),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    /** Required when moving a restricted/designated fundId to a different fund. */
    allowRestrictedFundChange: z.boolean().optional(),
    fundChangeNote: z.string().trim().min(1).max(2000).optional(),
    /** Replace the full gallery when provided. */
    mediaIds: projectMediaIdsSchema.optional(),
  })
  .strict();
export type UpdateProjectBody = z.infer<typeof updateProjectBodySchema>;

export const closeProjectBodySchema = z
  .object({
    dispositionNote: z.string().trim().min(1).max(5000),
    accountabilityReport: z.string().trim().min(1).max(20000).optional(),
    /** Defaults to church GENERAL unrestricted fund. */
    dispositionToFundId: z.guid().optional(),
  })
  .strict();
export type CloseProjectBody = z.infer<typeof closeProjectBodySchema>;

export const listProjectsQuerySchema = z
  .object({
    status: z.enum(PROJECT_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

export const createProjectAssignmentBodySchema = z
  .object({
    personId: z.guid(),
    role: z.string().trim().min(1).max(100).optional(),
    status: z.enum(PROJECT_ASSIGNMENT_STATUSES).optional(),
  })
  .strict();
export type CreateProjectAssignmentBody = z.infer<
  typeof createProjectAssignmentBodySchema
>;

export const createProjectContributionBodySchema = z
  .object({
    amountMinor: money,
    contributedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    personId: z.guid().optional(),
    currency: z.enum(CURRENCIES).optional(),
    paymentReference: z.string().trim().min(1).max(120).optional(),
    paymentMethod: z.enum(OFFERING_PAYMENT_METHODS).optional(),
    commitmentId: z.guid().optional(),
  })
  .strict();
export type CreateProjectContributionBody = z.infer<
  typeof createProjectContributionBodySchema
>;

export const decideProjectContributionBodySchema = z
  .object({
    action: z.enum(['verify', 'reject']),
    reason: z.string().trim().min(1).max(1000).optional(),
    incomeAccountId: z.guid().optional(),
    depositAccountId: z.guid().optional(),
    commitmentId: z.guid().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.action === 'reject' && !val.reason) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'reason is required when rejecting',
      });
    }
  });
export type DecideProjectContributionBody = z.infer<
  typeof decideProjectContributionBodySchema
>;

export const createProjectCommitmentBodySchema = z
  .object({
    /** Required for finance officers; members omit and the server uses the linked person. */
    personId: z.guid().optional(),
    amountMinor: money,
    currency: z.enum(CURRENCIES).optional(),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();
export type CreateProjectCommitmentBody = z.infer<
  typeof createProjectCommitmentBodySchema
>;

export const updateProjectCommitmentBodySchema = z
  .object({
    status: z.enum(PROJECT_COMMITMENT_STATUSES).optional(),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  })
  .strict();
export type UpdateProjectCommitmentBody = z.infer<
  typeof updateProjectCommitmentBodySchema
>;

export const expressProjectInterestBodySchema = z
  .object({
    note: z.string().trim().min(1).max(1000).optional(),
    /** Admin may express interest on behalf of a person; members use linked person. */
    personId: z.guid().optional(),
  })
  .strict();
export type ExpressProjectInterestBody = z.infer<
  typeof expressProjectInterestBodySchema
>;

export const decideProjectInterestBodySchema = z
  .object({
    action: z.enum(['accept', 'decline']),
    decisionNote: z.string().trim().min(1).max(1000).optional(),
    role: z.string().trim().min(1).max(100).optional(),
  })
  .strict();
export type DecideProjectInterestBody = z.infer<
  typeof decideProjectInterestBodySchema
>;

/** FIN-CFG-08 — empty/null = always dual-control. Amounts are integer minor units. */
const approvalCapMinor = z.number().int().min(0).max(1_000_000_000_000).nullable();

export const importBankStatementBodySchema = z
  .object({
    financialAccountId: z.guid(),
    csvText: z.string().min(1).max(2_000_000),
    fileName: z.string().trim().max(255).optional(),
    reconciliationId: z.guid().optional(),
    currency: z.enum(CURRENCIES).optional(),
  })
  .strict();
export type ImportBankStatementBody = z.infer<typeof importBankStatementBodySchema>;

export const createSupplierBodySchema = z
  .object({
    code: z.string().trim().min(1).max(50).regex(/^[A-Z0-9_-]+$/),
    name: z.string().trim().min(1).max(200),
    contactName: z.string().trim().max(200).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z.string().trim().email().max(200).optional(),
  })
  .strict();
export type CreateSupplierBody = z.infer<typeof createSupplierBodySchema>;

export const createSupplierInvoiceBodySchema = z
  .object({
    supplierId: z.guid(),
    invoiceNumber: z.string().trim().min(1).max(100),
    invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    amountMinor: money,
    currency: z.enum(CURRENCIES).optional(),
    expenseId: z.guid().optional(),
    attachmentMediaId: z.guid().optional(),
  })
  .strict();
export type CreateSupplierInvoiceBody = z.infer<
  typeof createSupplierInvoiceBodySchema
>;

export const updateApprovalCapsBodySchema = z
  .object({
    expenseAutoApproveMaxMinor: approvalCapMinor.optional(),
    budgetAutoApproveMaxMinor: approvalCapMinor.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, {
    message: 'At least one field is required',
  });
export type UpdateApprovalCapsBody = z.infer<typeof updateApprovalCapsBodySchema>;
