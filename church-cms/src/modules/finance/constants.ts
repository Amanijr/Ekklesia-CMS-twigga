export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'income', 'expense'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const FUND_TYPES = ['unrestricted', 'restricted', 'designated'] as const;
export type FundType = (typeof FUND_TYPES)[number];

export const ACTIVE_STATUSES = ['active', 'inactive'] as const;
export type ActiveStatus = (typeof ACTIVE_STATUSES)[number];

export const FINANCIAL_ACCOUNT_KINDS = ['bank', 'cash', 'mobile_money'] as const;
export type FinancialAccountKind = (typeof FINANCIAL_ACCOUNT_KINDS)[number];

export const FINANCE_CATEGORY_KINDS = ['income', 'expense'] as const;
export type FinanceCategoryKind = (typeof FINANCE_CATEGORY_KINDS)[number];

export const PERIOD_STATUSES = ['open', 'closed'] as const;
export const JOURNAL_STATUSES = ['draft', 'posted', 'reversed'] as const;
export const PLEDGE_STATUSES = ['open', 'partial', 'fulfilled', 'cancelled'] as const;

export const ACCOUNT_TRANSFER_STATUSES = ['posted', 'reversed'] as const;
export type AccountTransferStatus = (typeof ACCOUNT_TRANSFER_STATUSES)[number];

export const ACCOUNT_RECONCILIATION_STATUSES = [
  'open',
  'completed',
  'cancelled',
] as const;
export type AccountReconciliationStatus =
  (typeof ACCOUNT_RECONCILIATION_STATUSES)[number];

/** Income recording → verification → ledger post. */
export const OFFERING_STATUSES = [
  'recorded',
  'verified',
  'posted',
  'rejected',
] as const;
export type OfferingStatus = (typeof OFFERING_STATUSES)[number];

export const OFFERING_PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'mobile_money',
  'cheque',
  'other',
] as const;
export type OfferingPaymentMethod = (typeof OFFERING_PAYMENT_METHODS)[number];

export const CURRENCIES = ['TZS', 'USD', 'EUR'] as const;

export const PROJECT_STATUSES = [
  'draft',
  'pending_approval',
  'active',
  'closed',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** v1 enables voluntary + voluntary_commitment; required is rejected in service. */
export const PROJECT_CONTRIBUTION_POLICIES = [
  'voluntary',
  'voluntary_commitment',
  'required',
] as const;
export type ProjectContributionPolicy =
  (typeof PROJECT_CONTRIBUTION_POLICIES)[number];

export const PROJECT_CONTRIBUTION_STATUSES = [
  'pending',
  'posted',
  'rejected',
] as const;
export type ProjectContributionStatus =
  (typeof PROJECT_CONTRIBUTION_STATUSES)[number];

export const PROJECT_COMMITMENT_STATUSES = [
  'open',
  'partial',
  'fulfilled',
  'cancelled',
] as const;
export type ProjectCommitmentStatus =
  (typeof PROJECT_COMMITMENT_STATUSES)[number];

export const PROJECT_ASSIGNMENT_STATUSES = ['active', 'ended'] as const;
export type ProjectAssignmentStatus = (typeof PROJECT_ASSIGNMENT_STATUSES)[number];

export const PROJECT_INTEREST_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'withdrawn',
] as const;
export type ProjectInterestStatus = (typeof PROJECT_INTEREST_STATUSES)[number];

