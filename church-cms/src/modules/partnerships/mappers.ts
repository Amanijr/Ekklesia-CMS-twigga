import type {
  ministryPartnerships,
  partnershipContributions,
  partnershipDueItems,
} from './db-schema';

type Partnership = typeof ministryPartnerships.$inferSelect;
type Contribution = typeof partnershipContributions.$inferSelect;
type DueItem = typeof partnershipDueItems.$inferSelect;

/** Full confidential DTO — only for authorized finance leaders or self. */
export function toPartnershipConfidential(row: Partnership) {
  return {
    id: row.id,
    personId: row.personId,
    organisationalUnitId: row.organisationalUnitId,
    fundId: row.fundId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    frequency: row.frequency,
    customIntervalDays: row.customIntervalDays,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    paymentPreference: row.paymentPreference,
    memberNote: row.memberNote,
    financeNote: row.financeNote,
    status: row.status,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toContributionConfidential(row: Contribution) {
  return {
    id: row.id,
    partnershipId: row.partnershipId,
    dueItemId: row.dueItemId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    paidOn: row.paidOn,
    paymentMethod: row.paymentMethod,
    reference: row.reference,
    note: row.note,
    source: row.source,
    status: row.status,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    rejectionReason: row.rejectionReason,
    journalId: row.journalId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDueItemResponse(row: DueItem) {
  return {
    id: row.id,
    partnershipId: row.partnershipId,
    dueOn: row.dueOn,
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: row.status,
    periodKey: row.periodKey,
  };
}
