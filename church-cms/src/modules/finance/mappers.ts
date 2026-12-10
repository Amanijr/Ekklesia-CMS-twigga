type Fund = {
  id: string;
  code: string;
  name: string;
  fundType: string;
  status: string;
};
type Account = {
  id: string;
  code: string;
  name: string;
  accountType: string;
  parentId: string | null;
  status: string;
};
type FinancialAccount = {
  id: string;
  code: string;
  name: string;
  kind: string;
  ledgerAccountId: string;
  currency: string;
  status: string;
};
type FinanceCategory = {
  id: string;
  kind: string;
  code: string;
  name: string;
  defaultAccountId: string | null;
  defaultFundId: string | null;
  status: string;
};
type Year = {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  status: string;
};
type Offering = {
  id: string;
  serviceDate: string;
  fundId: string | null;
  incomeAccountId: string | null;
  depositAccountId: string | null;
  categoryId: string | null;
  financialAccountId: string | null;
  paymentMethod: string | null;
  reference: string | null;
  personId: string | null;
  amountMinor: number;
  currency: string;
  note: string | null;
  attachmentMediaId: string | null;
  status: string;
  journalId: string | null;
  createdBy: string | null;
  verifiedAt: Date | null;
  verifiedBy: string | null;
  verificationNote: string | null;
  rejectedAt: Date | null;
  rejectedBy: string | null;
  rejectionReason: string | null;
};
type Pledge = {
  id: string;
  personId: string | null;
  householdId: string | null;
  fundId: string | null;
  amountMinor: number;
  currency: string;
  dueOn: string | null;
  status: string;
};
type PledgeApplication = {
  id: string;
  pledgeId: string;
  journalId: string | null;
  amountMinor: number;
};
type Journal = {
  id: string;
  financialYearId: string;
  entryNumber: string | null;
  journalDate: string;
  memo: string | null;
  paymentMethod: string | null;
  status: string;
  reversesEntryId: string | null;
  postedAt: Date | null;
};
type Line = {
  id: string;
  accountId: string;
  fundId: string | null;
  debitMinor: number;
  creditMinor: number;
  currency: string;
  memo: string | null;
};
type AccountTransfer = {
  id: string;
  fromFinancialAccountId: string;
  toFinancialAccountId: string;
  amountMinor: number;
  currency: string;
  transferDate: string;
  memo: string | null;
  reference: string | null;
  journalId: string | null;
  status: string;
  createdAt: Date;
};
type AccountReconciliation = {
  id: string;
  financialAccountId: string;
  statementDate: string;
  statementBalanceMinor: number;
  beginningBalanceMinor: number;
  currency: string;
  status: string;
  note: string | null;
  completedAt: Date | null;
  completedBy: string | null;
  approvedAt: Date | null;
  approvedByUserId: string | null;
  createdAt: Date;
};
type Project = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  purpose: string | null;
  contributionPolicy: string;
  organisationalUnitId: string | null;
  fundId: string | null;
  budgetId: string | null;
  ownerPersonId: string | null;
  targetAmountMinor: number | null;
  currency: string;
  status: string;
  startsOn: string | null;
  endsOn: string | null;
  publishedAt: Date | null;
  closedAt: Date | null;
  closedByUserId: string | null;
  dispositionToFundId: string | null;
  dispositionNote: string | null;
  dispositionJournalId: string | null;
  accountabilityReport: unknown;
};
type ProjectAssignment = {
  id: string;
  projectId: string;
  personId: string;
  role: string | null;
  status: string;
};
type ProjectCommitment = {
  id: string;
  projectId: string;
  personId: string;
  amountMinor: number;
  currency: string;
  status: string;
  dueOn: string | null;
};
type ProjectContribution = {
  id: string;
  projectId: string;
  personId: string | null;
  commitmentId: string | null;
  amountMinor: number;
  currency: string;
  contributedOn: string;
  status: string;
  paymentReference: string | null;
  paymentMethod: string | null;
  recordedByUserId: string | null;
  verifiedByUserId: string | null;
  verifiedAt: Date | null;
  rejectedReason: string | null;
  journalId: string | null;
};
type ProjectInterest = {
  id: string;
  projectId: string;
  personId: string;
  note: string | null;
  status: string;
  decidedByUserId: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  resultingAssignmentId: string | null;
  createdAt: Date;
};

/** Same rules as pledges — commitments never create GL debt. */
export function commitmentStatusFromApplied(
  commitmentAmountMinor: number,
  appliedMinor: number,
  currentStatus: string,
): 'open' | 'partial' | 'fulfilled' | 'cancelled' {
  return pledgeStatusFromApplied(
    commitmentAmountMinor,
    appliedMinor,
    currentStatus,
  );
}

export function toFundResponse(row: Fund) {
  return { id: row.id, code: row.code, name: row.name, fundType: row.fundType, status: row.status };
}
export function toAccountResponse(row: Account) {
  return { id: row.id, code: row.code, name: row.name, accountType: row.accountType, parentId: row.parentId, status: row.status };
}
export function toFinancialAccountResponse(row: FinancialAccount, balanceMinor?: number) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    ledgerAccountId: row.ledgerAccountId,
    currency: row.currency,
    status: row.status,
    ...(balanceMinor !== undefined ? { balanceMinor } : {}),
  };
}
export function toFinanceCategoryResponse(row: FinanceCategory) {
  return {
    id: row.id,
    kind: row.kind,
    code: row.code,
    name: row.name,
    defaultAccountId: row.defaultAccountId,
    defaultFundId: row.defaultFundId,
    status: row.status,
  };
}
export function toFinancialYearResponse(row: Year) {
  return { id: row.id, label: row.label, startsOn: row.startsOn, endsOn: row.endsOn, status: row.status };
}
export function toOfferingResponse(
  row: Offering,
  opts?: {
    includePersonId?: boolean;
    recordedByName?: string | null;
    verifiedByName?: string | null;
    rejectedByName?: string | null;
  },
) {
  const includePersonId = opts?.includePersonId ?? false;
  return {
    id: row.id,
    serviceDate: row.serviceDate,
    fundId: row.fundId,
    incomeAccountId: row.incomeAccountId,
    depositAccountId: row.depositAccountId,
    categoryId: row.categoryId,
    financialAccountId: row.financialAccountId,
    paymentMethod: row.paymentMethod,
    reference: row.reference,
    personId: includePersonId ? row.personId : null,
    attributed: Boolean(row.personId),
    amountMinor: row.amountMinor,
    currency: row.currency,
    note: row.note,
    attachmentMediaId: row.attachmentMediaId,
    status: row.status,
    journalId: row.journalId,
    createdBy: row.createdBy,
    recordedByName: opts?.recordedByName ?? null,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    verifiedBy: row.verifiedBy,
    verifiedByName: opts?.verifiedByName ?? null,
    verificationNote: row.verificationNote,
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    rejectedBy: row.rejectedBy,
    rejectedByName: opts?.rejectedByName ?? null,
    rejectionReason: row.rejectionReason,
  };
}

/** Member-facing gift row (self only; no GL / verifier detail). */
export function toMemberGiftResponse(
  row: Offering,
  category?: { code: string | null; name: string | null } | null,
) {
  const memberStatus =
    row.status === 'posted'
      ? 'posted'
      : row.status === 'verified'
        ? 'confirmed'
        : row.status === 'rejected'
          ? 'rejected'
          : 'pending';
  const categoryCode = category?.code ?? null;
  const categoryName = category?.name ?? null;
  const isTithe = (categoryCode ?? '').toUpperCase() === 'TITHE';
  return {
    id: row.id,
    serviceDate: row.serviceDate,
    amountMinor: row.amountMinor,
    currency: row.currency,
    categoryId: row.categoryId,
    categoryCode,
    categoryName,
    isTithe,
    fundId: row.fundId,
    paymentMethod: row.paymentMethod,
    reference: row.reference,
    note: row.note,
    status: memberStatus,
  };
}
export function toPledgeResponse(row: Pledge, appliedMinor?: number) {
  return {
    id: row.id,
    personId: row.personId,
    householdId: row.householdId,
    fundId: row.fundId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    dueOn: row.dueOn,
    status: row.status,
    ...(appliedMinor !== undefined ? { appliedMinor } : {}),
  };
}

export function toPledgeApplicationResponse(row: PledgeApplication) {
  return {
    id: row.id,
    pledgeId: row.pledgeId,
    journalId: row.journalId,
    amountMinor: row.amountMinor,
  };
}

/** Derive pledge status from total applied vs pledge amount. */
export function pledgeStatusFromApplied(
  pledgeAmountMinor: number,
  appliedMinor: number,
  currentStatus: string,
): 'open' | 'partial' | 'fulfilled' | 'cancelled' {
  if (currentStatus === 'cancelled') return 'cancelled';
  if (appliedMinor <= 0) return 'open';
  if (appliedMinor >= pledgeAmountMinor) return 'fulfilled';
  return 'partial';
}
export function toJournalResponse(row: Journal, lines: Line[] = []) {
  return {
    id: row.id,
    financialYearId: row.financialYearId,
    entryNumber: row.entryNumber,
    journalDate: row.journalDate,
    memo: row.memo,
    paymentMethod: row.paymentMethod,
    status: row.status,
    reversesEntryId: row.reversesEntryId,
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
    lines: lines.map((l) => ({
      id: l.id,
      accountId: l.accountId,
      fundId: l.fundId,
      debitMinor: l.debitMinor,
      creditMinor: l.creditMinor,
      currency: l.currency,
      memo: l.memo,
    })),
  };
}

export function toAccountTransferResponse(row: AccountTransfer) {
  return {
    id: row.id,
    fromFinancialAccountId: row.fromFinancialAccountId,
    toFinancialAccountId: row.toFinancialAccountId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    transferDate: row.transferDate,
    memo: row.memo,
    reference: row.reference,
    journalId: row.journalId,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toAccountReconciliationResponse(
  row: AccountReconciliation,
  extras?: {
    clearedCount?: number;
    clearedNetMinor?: number;
    differenceMinor?: number;
  },
) {
  return {
    id: row.id,
    financialAccountId: row.financialAccountId,
    statementDate: row.statementDate,
    statementBalanceMinor: row.statementBalanceMinor,
    beginningBalanceMinor: row.beginningBalanceMinor,
    currency: row.currency,
    status: row.status,
    note: row.note,
    completedAt: row.completedAt?.toISOString() ?? null,
    completedBy: row.completedBy,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    approvedByUserId: row.approvedByUserId,
    createdAt: row.createdAt.toISOString(),
    ...(extras?.clearedCount !== undefined
      ? { clearedCount: extras.clearedCount }
      : {}),
    ...(extras?.clearedNetMinor !== undefined
      ? { clearedNetMinor: extras.clearedNetMinor }
      : {}),
    ...(extras?.differenceMinor !== undefined
      ? { differenceMinor: extras.differenceMinor }
      : {}),
  };
}

export function toProjectMediaResponse(row: {
  id: string;
  mediaAssetId: string;
  sortOrder: number;
  caption: string | null;
}) {
  return {
    id: row.id,
    mediaAssetId: row.mediaAssetId,
    sortOrder: row.sortOrder,
    caption: row.caption,
    url: `/api/v1/media/${row.mediaAssetId}/content`,
  };
}

export function toProjectResponse(
  row: Project,
  extras?: {
    assignments?: ProjectAssignment[];
    contributions?: ProjectContribution[];
    commitments?: ProjectCommitment[];
    interestRequests?: ProjectInterest[];
    media?: Array<{
      id: string;
      mediaAssetId: string;
      sortOrder: number;
      caption: string | null;
    }>;
    targetAmountMinor?: number | null;
    committedMinor?: number;
    pendingMinor?: number;
    postedMinor?: number;
  },
) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    purpose: row.purpose,
    contributionPolicy: row.contributionPolicy,
    organisationalUnitId: row.organisationalUnitId,
    fundId: row.fundId,
    budgetId: row.budgetId,
    ownerPersonId: row.ownerPersonId,
    targetAmountMinor: row.targetAmountMinor,
    currency: row.currency,
    status: row.status,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
    closedByUserId: row.closedByUserId,
    dispositionToFundId: row.dispositionToFundId,
    dispositionNote: row.dispositionNote,
    dispositionJournalId: row.dispositionJournalId,
    accountabilityReport: row.accountabilityReport,
    /** Posted income only — not commitments or pending. */
    raisedMinor: extras?.postedMinor ?? undefined,
    committedMinor: extras?.committedMinor ?? undefined,
    pendingMinor: extras?.pendingMinor ?? undefined,
    postedMinor: extras?.postedMinor ?? undefined,
    media: extras?.media?.map(toProjectMediaResponse),
    coverUrl: extras?.media?.[0]
      ? `/api/v1/media/${extras.media[0].mediaAssetId}/content`
      : null,
    assignments: extras?.assignments?.map((a) => ({
      id: a.id,
      personId: a.personId,
      role: a.role,
      status: a.status,
    })),
    commitments: extras?.commitments?.map(toProjectCommitmentResponse),
    contributions: extras?.contributions?.map(toProjectContributionResponse),
    interestRequests: extras?.interestRequests?.map(toProjectInterestResponse),
  };
}

export function toProjectCommitmentResponse(row: ProjectCommitment) {
  return {
    id: row.id,
    projectId: row.projectId,
    personId: row.personId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    status: row.status,
    dueOn: row.dueOn,
  };
}

export function toProjectInterestResponse(
  row: Pick<
    ProjectInterest,
    | 'id'
    | 'projectId'
    | 'personId'
    | 'note'
    | 'status'
    | 'decidedByUserId'
    | 'decidedAt'
    | 'decisionNote'
    | 'resultingAssignmentId'
    | 'createdAt'
  >,
) {
  return {
    id: row.id,
    projectId: row.projectId,
    personId: row.personId,
    note: row.note,
    status: row.status,
    decidedByUserId: row.decidedByUserId,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    decisionNote: row.decisionNote,
    resultingAssignmentId: row.resultingAssignmentId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toProjectAssignmentResponse(row: ProjectAssignment) {
  return {
    id: row.id,
    projectId: row.projectId,
    personId: row.personId,
    role: row.role,
    status: row.status,
  };
}

export function toProjectContributionResponse(row: ProjectContribution) {
  return {
    id: row.id,
    projectId: row.projectId,
    personId: row.personId,
    commitmentId: row.commitmentId,
    amountMinor: row.amountMinor,
    currency: row.currency,
    contributedOn: row.contributedOn,
    status: row.status,
    paymentReference: row.paymentReference,
    paymentMethod: row.paymentMethod,
    recordedByUserId: row.recordedByUserId,
    verifiedByUserId: row.verifiedByUserId,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    rejectedReason: row.rejectedReason,
    journalId: row.journalId,
  };
}
