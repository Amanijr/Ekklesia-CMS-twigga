type Partnership = {
  id: string;
  personId: string;
  organisationalUnitId: string | null;
  fundId: string | null;
  amountMinor: number;
  currency: string;
  frequency: string;
  customIntervalDays: number | null;
  startsOn: string;
  endsOn: string | null;
  paymentPreference: string | null;
  memberNote: string | null;
  financeNote: string | null;
  status: string;
  approvedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
};
type Contribution = {
  id: string;
  partnershipId: string;
  dueItemId: string | null;
  amountMinor: number;
  currency: string;
  paidOn: string;
  paymentMethod: string | null;
  reference: string | null;
  note: string | null;
  source: string;
  status: string;
  verifiedAt: Date | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  journalId: string | null;
  createdAt: Date;
};
type DueItem = {
  id: string;
  partnershipId: string;
  dueOn: string;
  amountMinor: number;
  currency: string;
  status: string;
  periodKey: string;
};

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
