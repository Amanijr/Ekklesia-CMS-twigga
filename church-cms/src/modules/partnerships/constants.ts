export const PARTNERSHIP_FREQUENCIES = [
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'annually',
  'custom',
] as const;
export type PartnershipFrequency = (typeof PARTNERSHIP_FREQUENCIES)[number];

export const PARTNERSHIP_STATUSES = [
  'pending',
  'active',
  'paused',
  'ended',
  'rejected',
] as const;
export type PartnershipStatus = (typeof PARTNERSHIP_STATUSES)[number];

export const CONTRIBUTION_STATUSES = [
  'pending',
  'verified',
  'rejected',
] as const;
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

export const CONTRIBUTION_SOURCES = ['member', 'finance'] as const;
export type ContributionSource = (typeof CONTRIBUTION_SOURCES)[number];

export const PARTNERSHIP_PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'mobile_money',
  'cheque',
  'other',
] as const;

/** Default privacy floor for ministry aggregate exact totals. */
export const DEFAULT_AGGREGATE_MIN_PARTNERS = 3;

export const PARTNERSHIP_DUE_ITEM_STATUSES = [
  'open',
  'partial',
  'paid',
  'waived',
  'cancelled',
] as const;
export type PartnershipDueItemStatus =
  (typeof PARTNERSHIP_DUE_ITEM_STATUSES)[number];
