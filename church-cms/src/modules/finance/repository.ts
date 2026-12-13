/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './repository-twigga';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import type {
  CreateAccountBody, CreateAccountReconciliationBody, CreateAccountTransferBody,
  CreateFinanceCategoryBody, CreateFinancialAccountBody, CreateFinancialYearBody,
  CreateFundBody, CreateJournalBody, CreateOfferingBody, CreatePledgeApplicationBody,
  CreatePledgeBody, ListAccountReconciliationsQuery, ListAccountTransfersQuery,
  ListFinanceCategoriesQuery, ListFinancialAccountsQuery, ListJournalsQuery,
  CreateProjectAssignmentBody, CreateProjectBody, CreateProjectCommitmentBody,
  CreateProjectContributionBody, ExpressProjectInterestBody, ListOfferingsQuery,
  ListProjectsQuery, ListUnpaidPledgesQuery, UpdateAccountBody, UpdateFinanceCategoryBody,
  UpdateFinancialAccountBody, UpdateFundBody, UpdateProjectBody,
} from './schemas';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function listFunds(db: Db, ctx: Ctx) {
   return (await twigga.listFundsTwigga(ctx)) as any;
}
export async function getFund(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getFundTwigga(ctx, id)) as any;
}
export async function insertFund(db: Db, ctx: Ctx, body: CreateFundBody) {
   return (await twigga.insertFundTwigga(ctx, body)) as any;
}
export async function updateFund(db: Db, ctx: Ctx, id: string, body: UpdateFundBody) {
   return (await twigga.updateFundTwigga(ctx, id, body)) as any;
}

export async function listAccounts(db: Db, ctx: Ctx) {
   return (await twigga.listAccountsTwigga(ctx)) as any;
}
export async function getAccount(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getAccountTwigga(ctx, id)) as any;
}
export async function insertAccount(db: Db, ctx: Ctx, body: CreateAccountBody) {
   return (await twigga.insertAccountTwigga(ctx, body)) as any;
}
export async function updateAccount(db: Db, ctx: Ctx, id: string, body: UpdateAccountBody) {
   return (await twigga.updateAccountTwigga(ctx, id, body)) as any;
}

export async function listFinancialAccounts(
  db: Db,
  ctx: Ctx,
  query: ListFinancialAccountsQuery = { limit: 100 },
) {
   return (await twigga.listFinancialAccountsTwigga(ctx, query)) as any;
}
export async function getFinancialAccount(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getFinancialAccountTwigga(ctx, id)) as any;
}
export async function insertFinancialAccount(db: Db, ctx: Ctx, body: CreateFinancialAccountBody) {
   return (await twigga.insertFinancialAccountTwigga(ctx, body)) as any;
}
export async function updateFinancialAccount(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateFinancialAccountBody,
) {
   return (await twigga.updateFinancialAccountTwigga(ctx, id, body)) as any;
}

export async function listFinanceCategories(
  db: Db,
  ctx: Ctx,
  query: ListFinanceCategoriesQuery = { limit: 100 },
) {
   return (await twigga.listFinanceCategoriesTwigga(ctx, query)) as any;
}
export async function getFinanceCategory(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getFinanceCategoryTwigga(ctx, id)) as any;
}

export async function getFinanceCategoryByCode(
  db: Db,
  ctx: Ctx,
  kind: 'income' | 'expense',
  code: string,
) {
   return (await twigga.getFinanceCategoryByCodeTwigga(ctx, kind, code)) as any;
}
export async function insertFinanceCategory(db: Db, ctx: Ctx, body: CreateFinanceCategoryBody) {
   return (await twigga.insertFinanceCategoryTwigga(ctx, body)) as any;
}
export async function updateFinanceCategory(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateFinanceCategoryBody,
) {
   return (await twigga.updateFinanceCategoryTwigga(ctx, id, body)) as any;
}

/** Posted GL net (debit − credit) per account for asset cashbook balances. */
export async function accountBalancesFromPosted(
  db: Db,
  ctx: Ctx,
  accountIds: string[],
  from?: string,
  to?: string,
): Promise<Map<string, number>> {
  if (accountIds.length === 0) return new Map<string, number>();
  return (await twigga.accountBalancesFromPostedTwigga(ctx, accountIds, from, to)) as Map<string, number>;
}

/** Period income (credit − debit on income) and expense (debit − credit on expense) from posted journals. */
export async function postedIncomeExpense(
  db: Db,
  ctx: Ctx,
  from?: string,
  to?: string,
): Promise<{ incomeMinor: number; expenseMinor: number; currency: string }> {
  return (await twigga.postedIncomeExpenseTwigga(ctx, from, to)) as { incomeMinor: number; expenseMinor: number; currency: string };
}

export async function listFinancialYears(db: Db, ctx: Ctx) {
   return (await twigga.listFinancialYearsTwigga(ctx)) as any;
}
export async function getFinancialYear(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getFinancialYearTwigga(ctx, id)) as any;
}
export async function insertFinancialYear(db: Db, ctx: Ctx, body: CreateFinancialYearBody) {
   return (await twigga.insertFinancialYearTwigga(ctx, body)) as any;
}
export async function findOpenFinancialYearCovering(db: Db, ctx: Ctx, onDate: string) {
   return (await twigga.findOpenFinancialYearCoveringTwigga(ctx, onDate)) as any;
}

export async function listOfferings(db: Db, ctx: Ctx, query: ListOfferingsQuery) {
   return (await twigga.listOfferingsTwigga(ctx, query)) as any;
}
export async function getOffering(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getOfferingTwigga(ctx, id)) as any;
}
export async function insertOffering(
  db: Db,
  ctx: Ctx,
  body: CreateOfferingBody & {
    incomeAccountId?: string;
    depositAccountId?: string;
    fundId?: string;
  },
) {
   return (await twigga.insertOfferingTwigga(ctx, body)) as any;
}

export async function updateOffering(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  patch: {
    serviceDate?: string;
    amountMinor?: number;
    currency?: string;
    fundId?: string | null;
    incomeAccountId?: string | null;
    depositAccountId?: string | null;
    categoryId?: string | null;
    financialAccountId?: string | null;
    paymentMethod?: string | null;
    reference?: string | null;
    note?: string | null;
    attachmentMediaId?: string | null;
    resubmit?: boolean;
  },
) {
   return (await twigga.updateOfferingTwigga(ctx, offeringId, patch)) as any;
}

export async function markOfferingVerified(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  note?: string,
) {
   return (await twigga.markOfferingVerifiedTwigga(ctx, offeringId, note)) as any;
}

export async function markOfferingRejected(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  reason: string | undefined,
) {
   return (await twigga.markOfferingRejectedTwigga(ctx, offeringId, reason)) as any;
}

export async function linkOfferingJournal(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  journalId: string,
) {
   return (await twigga.linkOfferingJournalTwigga(ctx, offeringId, journalId)) as any;
}

export async function offeringDailySummary(
  db: Db,
  ctx: Ctx,
  serviceDate: string,
) {
  return (await twigga.offeringDailySummaryTwigga(ctx, serviceDate)) as Array<{ categoryId: string | null; status: string; currency: string; count: number; amountMinor: number }>;
}

export async function listMyAttributedOfferings(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  return (await twigga.listMyAttributedOfferingsTwigga(ctx, personId, limit)) as any;
}

export async function listPledges(db: Db, ctx: Ctx) {
   return (await twigga.listPledgesTwigga(ctx)) as any;
}
export async function getPledge(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getPledgeTwigga(ctx, id)) as any;
}
export async function insertPledge(db: Db, ctx: Ctx, body: CreatePledgeBody) {
   return (await twigga.insertPledgeTwigga(ctx, body)) as any;
}
export async function insertPledgeFollowUp(db: Db, ctx: Ctx, pledgeId: string, note: string) {
   return (await twigga.insertPledgeFollowUpTwigga(ctx, pledgeId, note)) as any;
}

export async function insertPledgeApplication(
  db: Db,
  ctx: Ctx,
  pledgeId: string,
  body: CreatePledgeApplicationBody,
) {
   return (await twigga.insertPledgeApplicationTwigga(ctx, pledgeId, body)) as any;
}

export async function getPledgeApplication(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getPledgeApplicationTwigga(ctx.churchId, id)) as any;
}

export async function sumPledgeApplications(db: Db, ctx: Ctx, pledgeId: string) {
   return (await twigga.sumPledgeApplicationsTwigga(ctx.churchId, pledgeId)) as number;
}

export async function updatePledgeStatus(
  db: Db,
  ctx: Ctx,
  pledgeId: string,
  status: string,
) {
   return (await twigga.updatePledgeStatusTwigga(ctx, pledgeId, status)) as any;
}

export async function listUnpaidPledges(
  db: Db,
  ctx: Ctx,
  query: ListUnpaidPledgesQuery & { personId?: string },
) {
   return (await twigga.listUnpaidPledgesTwigga(ctx, query)) as any;
}

export async function getJournal(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getJournalTwigga(ctx, id)) as any;
}
export async function listJournals(db: Db, ctx: Ctx, query: ListJournalsQuery) {
   return (await twigga.listJournalsTwigga(ctx, query)) as any;
}
/** Lines for many journals in one query (list views). */
export async function listJournalLinesFor(db: Db, ctx: Ctx, journalIds: string[]) {
   return (await twigga.listJournalLinesForTwigga(ctx, journalIds)) as any;
}
export async function listJournalLines(db: Db, ctx: Ctx, journalId: string) {
   return (await twigga.listJournalLinesTwigga(ctx, journalId)) as any;
}
export async function insertJournal(db: Db, ctx: Ctx, body: CreateJournalBody) {
   return (await twigga.insertJournalTwigga(ctx, body)) as any;
}
export async function markJournalPosted(db: Db, ctx: Ctx, id: string) {
   return (await twigga.markJournalPostedTwigga(ctx, id)) as any;
}

export async function markJournalReversed(db: Db, ctx: Ctx, id: string) {
   return (await twigga.markJournalReversedTwigga(ctx, id)) as any;
}

export async function findReversalForJournal(db: Db, ctx: Ctx, originalId: string) {
   return (await twigga.findReversalForJournalTwigga(ctx, originalId)) as any;
}

export async function insertReversingJournal(
  db: Db,
  ctx: Ctx,
  input: {
    financialYearId: string;
    entryNumber: string;
    journalDate: string;
    memo?: string;
    paymentMethod?: string | null;
    reversesEntryId: string;
    lines: Array<{
      accountId: string;
      fundId?: string | null;
      debitMinor: number;
      creditMinor: number;
      currency: string;
      memo?: string | null;
    }>;
  },
) {
   return (await twigga.insertReversingJournalTwigga(ctx, input)) as any;
}

export async function countDraftJournalsForYear(db: Db, ctx: Ctx, financialYearId: string) {
   return (await twigga.countDraftJournalsForYearTwigga(ctx, financialYearId)) as number;
}

export async function closeFinancialYear(db: Db, ctx: Ctx, id: string) {
   return (await twigga.closeFinancialYearTwigga(ctx, id)) as any;
}

export async function getBudget(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getBudgetTwigga(ctx, id)) as any;
}

function defaultProjectCode(id: string): string {
  return `PRJ-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export async function insertProject(db: Db, ctx: Ctx, body: CreateProjectBody) {
   return (await twigga.insertProjectTwigga(ctx, body)) as any;
}

export async function listProjectMedia(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.listProjectMediaTwigga(ctx.churchId, projectId)) as any;
}

export async function listProjectMediaForProjects(
  db: Db,
  ctx: Ctx,
  projectIds: string[],
) {
   return (await twigga.listProjectMediaForProjectsTwigga(ctx.churchId, projectIds)) as any;
}

/** Replace the full gallery for a project (soft-delete then insert). */
export async function replaceProjectMedia(
  db: Db,
  ctx: Ctx,
  projectId: string,
  mediaIds: string[],
) {
   return (await twigga.replaceProjectMediaTwigga(ctx, projectId, mediaIds)) as any;
}

export async function updateProject(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateProjectBody,
) {
   return (await twigga.updateProjectTwigga(ctx, id, body)) as any;
}

export async function setProjectLifecycleStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
  extras?: {
    publishedAt?: Date | null;
    closedAt?: Date | null;
    closedByUserId?: string | null;
    dispositionToFundId?: string | null;
    dispositionNote?: string | null;
    dispositionJournalId?: string | null;
    accountabilityReport?: string | null;
  },
) {
   return (await twigga.setProjectLifecycleStatusTwigga(ctx, id, status, extras)) as any;
}

export async function findPendingProjectApproval(
  db: Db,
  ctx: Ctx,
  projectId: string,
) {
   return (await twigga.findPendingProjectApprovalTwigga(ctx, projectId)) as any;
}

export async function getProject(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getProjectTwigga(ctx, id)) as any;
}

export async function listProjects(db: Db, ctx: Ctx, query: ListProjectsQuery) {
   return (await twigga.listProjectsTwigga(ctx, query)) as any;
}

export async function listProjectAssignments(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.listProjectAssignmentsTwigga(ctx.churchId, projectId)) as any;
}

export async function listProjectContributions(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.listProjectContributionsTwigga(ctx.churchId, projectId)) as any;
}

export async function sumProjectContributionsByStatus(
  db: Db,
  ctx: Ctx,
  projectId: string,
  status: 'pending' | 'posted' | 'rejected',
) {
   return (await twigga.sumProjectContributionsByStatusTwigga(ctx.churchId, projectId, status)) as number;
}

/** @deprecated Use sumProjectContributionsByStatus(..., 'posted') for income totals. */
export async function sumProjectContributions(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.sumProjectContributionsTwigga(ctx.churchId, projectId)) as number;
}

export async function sumProjectCommitments(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.sumProjectCommitmentsTwigga(ctx.churchId, projectId)) as number;
}

export async function listProjectCommitments(db: Db, ctx: Ctx, projectId: string) {
   return (await twigga.listProjectCommitmentsTwigga(ctx.churchId, projectId)) as any;
}

export async function getProjectCommitment(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getProjectCommitmentTwigga(ctx.churchId, id)) as any;
}

export async function insertProjectCommitment(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectCommitmentBody & { personId: string },
) {
   return (await twigga.insertProjectCommitmentTwigga(ctx, projectId, body)) as any;
}

export async function setProjectCommitmentStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
) {
   return (await twigga.setProjectCommitmentStatusTwigga(ctx, id, status)) as any;
}

export async function sumPostedAgainstCommitment(db: Db, ctx: Ctx, commitmentId: string) {
   return (await twigga.sumPostedAgainstCommitmentTwigga(ctx.churchId, commitmentId)) as number;
}

export async function findAllocatableCommitment(
  db: Db,
  ctx: Ctx,
  projectId: string,
  personId: string,
) {
   return (await twigga.findAllocatableCommitmentTwigga(ctx.churchId, projectId, personId)) as any;
}

export async function insertProjectAssignment(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectAssignmentBody,
) {
   return (await twigga.insertProjectAssignmentTwigga(ctx, projectId, body)) as any;
}

export async function getProjectAssignment(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getProjectAssignmentTwigga(ctx.churchId, id)) as any;
}

export async function insertProjectContribution(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectContributionBody,
) {
   return (await twigga.insertProjectContributionTwigga(ctx, projectId, body)) as any;
}

export async function getProjectContribution(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getProjectContributionTwigga(ctx.churchId, id)) as any;
}

export async function getProjectContributionInChurch(
  db: Db,
  ctx: Ctx,
  id: string,
) {
   return (await twigga.getProjectContributionInChurchTwigga(ctx, id)) as any;
}

export async function markProjectContributionPosted(
  db: Db,
  ctx: Ctx,
  id: string,
  journalId: string,
  commitmentId: string | null,
) {
   return (await twigga.markProjectContributionPostedTwigga(ctx, id, journalId, commitmentId)) as any;
}

export async function markProjectContributionRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason: string,
) {
   return (await twigga.markProjectContributionRejectedTwigga(ctx, id, reason)) as any;
}

export async function linkProjectContributionCommitment(
  db: Db,
  ctx: Ctx,
  id: string,
  commitmentId: string,
) {
   return (await twigga.linkProjectContributionCommitmentTwigga(ctx, id, commitmentId)) as any;
}

export async function insertProjectInterest(
  db: Db,
  ctx: Ctx,
  projectId: string,
  personId: string,
  body: ExpressProjectInterestBody,
) {
   return (await twigga.insertProjectInterestTwigga(ctx, projectId, personId, body)) as any;
}

export async function getProjectInterest(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getProjectInterestTwigga(ctx, id)) as any;
}

export async function listProjectInterests(db: Db, ctx: Ctx, projectId: string, status = 'pending') {
   return (await twigga.listProjectInterestsTwigga(ctx.churchId, projectId, status)) as any;
}

export async function findPendingProjectInterest(
  db: Db,
  ctx: Ctx,
  projectId: string,
  personId: string,
) {
   return (await twigga.findPendingProjectInterestTwigga(ctx.churchId, projectId, personId)) as any;
}

export async function decideProjectInterestRow(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'accepted' | 'declined',
  decisionNote: string | undefined,
  resultingAssignmentId?: string,
) {
   return (await twigga.decideProjectInterestRowTwigga(ctx, id, status, decisionNote, resultingAssignmentId)) as any;
}

export async function listAccountTransfers(
  db: Db,
  ctx: Ctx,
  query: ListAccountTransfersQuery,
) {
   return (await twigga.listAccountTransfersTwigga(ctx, query)) as any;
}

export async function getAccountTransfer(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getAccountTransferTwigga(ctx, id)) as any;
}

export async function insertAccountTransfer(
  db: Db,
  ctx: Ctx,
  body: CreateAccountTransferBody,
  journalId: string,
) {
   return (await twigga.insertAccountTransferTwigga(ctx, body, journalId)) as any;
}

export async function listAccountReconciliations(
  db: Db,
  ctx: Ctx,
  query: ListAccountReconciliationsQuery,
) {
   return (await twigga.listAccountReconciliationsTwigga(ctx, query)) as any;
}

export async function getAccountReconciliation(db: Db, ctx: Ctx, id: string) {
   return (await twigga.getAccountReconciliationTwigga(ctx, id)) as any;
}

export async function findOpenAccountReconciliation(
  db: Db,
  ctx: Ctx,
  financialAccountId: string,
) {
   return (await twigga.findOpenAccountReconciliationTwigga(ctx, financialAccountId)) as any;
}

export async function findLatestCompletedReconciliation(
  db: Db,
  ctx: Ctx,
  financialAccountId: string,
) {
   return (await twigga.findLatestCompletedReconciliationTwigga(ctx, financialAccountId)) as any;
}

export async function insertAccountReconciliation(
  db: Db,
  ctx: Ctx,
  body: CreateAccountReconciliationBody,
  beginningBalanceMinor: number,
  currency: string,
) {
   return (await twigga.insertAccountReconciliationTwigga(ctx, body, beginningBalanceMinor, currency)) as any;
}

export async function markReconciliationCompleted(
  db: Db,
  ctx: Ctx,
  id: string,
) {
   return (await twigga.markReconciliationCompletedTwigga(ctx, id)) as any;
}

export async function markReconciliationCancelled(
  db: Db,
  ctx: Ctx,
  id: string,
) {
   return (await twigga.markReconciliationCancelledTwigga(ctx, id)) as any;
}

export async function listClearedJournalLineIds(
  db: Db,
  ctx: Ctx,
  reconciliationId: string,
) {
   return (await twigga.listClearedJournalLineIdsTwigga(ctx.churchId, reconciliationId)) as string[];
}

export async function replaceReconciliationClears(
  db: Db,
  ctx: Ctx,
  reconciliationId: string,
  journalLineIds: string[],
) {
   return (await twigga.replaceReconciliationClearsTwigga(ctx, reconciliationId, journalLineIds)) as any;
}

export async function deleteReconciliationClears(db: Db, ctx: Ctx, reconciliationId: string) {
   return (await twigga.deleteReconciliationClearsTwigga(ctx.churchId, reconciliationId)) as any;
}

/** Cleared net (debit − credit) for lines on this recon. */
export async function sumClearedNetMinor(db: Db, ctx: Ctx, reconciliationId: string) {
   return (await twigga.sumClearedNetMinorTwigga(ctx, reconciliationId)) as number;
}

/**
 * Posted lines on a ledger account up to statement date that are not cleared
 * on any completed reconciliation (available for the open session).
 */
export async function listReconcilableJournalLines(
  db: Db,
  ctx: Ctx,
  ledgerAccountId: string,
  statementDate: string,
  currentReconciliationId: string,
) {
  return (await twigga.listReconcilableJournalLinesTwigga(ctx, ledgerAccountId, statementDate, currentReconciliationId)) as Array<{ id: string; journalId: string; entryNumber: string; journalDate: string; debitMinor: number; creditMinor: number; currency: string; memo: string | null; journalMemo: string | null; cleared: boolean }>;
}

export async function assertJournalLinesBelongToLedger(
  db: Db,
  ctx: Ctx,
  ledgerAccountId: string,
  journalLineIds: string[],
  statementDate: string,
) {
   return (await twigga.assertJournalLinesBelongToLedgerTwigga(ctx, ledgerAccountId, journalLineIds, statementDate)) as any;
}
