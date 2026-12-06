import type {
  accountReconciliations,
  accountTransfers,
  accounts,
  financeCategories,
  financialAccounts,
  financialYears,
  funds,
  journalLines,
  journals,
  offerings,
  pledgeApplications,
  pledges,
  projectAssignments,
  projectCommitments,
  projectContributions,
  projectInterestRequests,
  projects,
} from './db-schema';

type Fund = typeof funds.$inferSelect;
type Account = typeof accounts.$inferSelect;
type FinancialAccount = typeof financialAccounts.$inferSelect;
type FinanceCategory = typeof financeCategories.$inferSelect;
type Year = typeof financialYears.$inferSelect;
type Offering = typeof offerings.$inferSelect;
type Pledge = typeof pledges.$inferSelect;
type PledgeApplication = typeof pledgeApplications.$inferSelect;
type Journal = typeof journals.$inferSelect;
type Line = typeof journalLines.$inferSelect;
type AccountTransfer = typeof accountTransfers.$inferSelect;
type AccountReconciliation = typeof accountReconciliations.$inferSelect;
type Project = typeof projects.$inferSelect;
type ProjectAssignment = typeof projectAssignments.$inferSelect;
type ProjectCommitment = typeof projectCommitments.$inferSelect;
type ProjectContribution = typeof projectContributions.$inferSelect;
type ProjectInterest = typeof projectInterestRequests.$inferSelect;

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
