/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as govTwigga from './repository-twigga';
import { ATTENDANCE_BAND_THRESHOLDS, type AttendanceBand } from './constants';
import type { ApprovalSubjectSummary } from './mappers';
import type {
  CreateAppointmentRequestBody,
  CreateBudgetBody,
  CreateDelegationBody,
  CreateExpenseBody,
  CreateMeetingMinutesBody,
  CreateSavedReportBody,
  ListApprovalsQuery,
  ListDelegationsQuery,
  ListExpensesQuery,
  UpdateExpenseBody,
} from './schemas';

export async function insertExpense(db: Db, ctx: Ctx, body: CreateExpenseBody) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.insertExpenseTwigga(ctx, body) as any;
}

export async function updateExpense(
  db: Db,
  ctx: Ctx,
  id: string,
  patch: UpdateExpenseBody & { status?: string },
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.updateExpenseTwigga(ctx, id, patch) as any;
}

export async function linkExpenseJournal(
  db: Db,
  ctx: Ctx,
  expenseId: string,
  journalId: string,
  extras?: {
    paymentMethod?: string;
    paymentReference?: string;
    paymentAttachmentMediaId?: string;
    financialAccountId?: string;
    paymentAccountId?: string;
  },
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.linkExpenseJournalTwigga(ctx, expenseId, journalId, extras) as any;
}

/** Actor who approved this expense (for pay ≠ approve SoD). */
export async function findExpenseApproverUserId(
  db: Db,
  ctx: Ctx,
  expenseId: string,
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.findExpenseApproverUserIdTwigga(ctx, expenseId) as any;
}

export async function getExpense(db: Db, ctx: Ctx, id: string) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.getExpenseTwigga(ctx, id) as any;
}

export async function listExpenses(db: Db, ctx: Ctx, query: ListExpensesQuery) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.listExpensesTwigga(ctx, query) as any;
}

/** Expenses still in the approval/pay pipeline for a project (blocks close). */
export async function countOpenExpensesForProject(db: Db, ctx: Ctx, projectId: string) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.countOpenExpensesForProjectTwigga(ctx, projectId) as any;
}

export async function setExpenseStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.setExpenseStatusTwigga(ctx, id, status) as any;
}

export async function insertApprovalRequest(
  db: Db,
  ctx: Ctx,
  subjectType: string,
  subjectId: string,
  opts?: { submissionNote?: string; attachmentMediaId?: string },
) {
  
    return govTwigga.insertApprovalRequestTwigga(
      ctx,
      subjectType,
      subjectId,
      opts,
    ) as any;
}

export async function listApprovalRequests(
  db: Db,
  ctx: Ctx,
  query: ListApprovalsQuery,
) {
  
    return govTwigga.listApprovalRequestsTwigga(ctx, query) as any;
}

export async function getApprovalRequest(db: Db, ctx: Ctx, id: string) {
  
    return govTwigga.getApprovalRequestTwigga(ctx, id) as any;
}

export async function findPendingApprovalBySubject(
  db: Db,
  ctx: Ctx,
  subjectType: string,
  subjectId: string,
) {
  
    return govTwigga.findPendingApprovalBySubjectTwigga(
      ctx,
      subjectType,
      subjectId,
    ) as any;
}

export async function cancelApprovalRequest(
  db: Db,
  ctx: Ctx,
  approvalId: string,
  note?: string,
) {
  
    await govTwigga.cancelApprovalRequestTwigga(ctx, approvalId, note);
    return;
}

export async function recordApprovalDecision(
  db: Db,
  ctx: Ctx,
  approvalId: string,
  action: 'approve' | 'request_changes' | 'reject',
  note: string | undefined,
) {
  
    await govTwigga.recordApprovalDecisionTwigga(
      ctx,
      approvalId,
      action,
      note,
    );
    return;
}

export async function listApprovalActionsForRequests(
  db: Db,
  approvalIds: readonly string[],
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    return govTwigga.listApprovalActionsForRequestsTwigga(ctx, approvalIds) as any;
}

export async function listApprovalsForSubjects(
  db: Db,
  ctx: Ctx,
  subjectType: string,
  subjectIds: readonly string[],
) {
  
    return govTwigga.listApprovalsForSubjectsTwigga(
      ctx,
      subjectType,
      subjectIds,
    ) as any;
}

export async function resolveApprovalSubjectSummaries(
  db: Db,
  ctx: Ctx,
  rows: ReadonlyArray<{
    id: string;
    subjectType: string;
    subjectId: string;
    [key: string]: unknown;
  }>,
): Promise<Map<string, ApprovalSubjectSummary>> {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.resolveApprovalSubjectSummariesTwigga(ctx, rows) as any;
}

export async function countMembershipsByStatus(db: Db, ctx: Ctx) {
  
    const dash = await import('./dashboards-twigga');
    return dash.countMembershipsByStatusTwigga(ctx) as any;
}

export async function countPending(db: Db, ctx: Ctx) {
  
    const dash = await import('./dashboards-twigga');
    return dash.countPendingTwigga(ctx) as any;
}

export async function listDelegations(db: Db, ctx: Ctx, query: ListDelegationsQuery) {
  
    return govTwigga.listDelegationsTwigga(ctx, query) as any;
}

export async function getDelegation(db: Db, ctx: Ctx, id: string) {
  
    return govTwigga.getDelegationTwigga(ctx, id) as any;
}

export async function insertDelegation(
  db: Db,
  ctx: Ctx,
  body: CreateDelegationBody,
) {
  
    return govTwigga.insertDelegationTwigga(ctx, body) as any;
}

export async function revokeDelegation(db: Db, ctx: Ctx, id: string) {
  
    await govTwigga.revokeDelegationTwigga(ctx, id);
    return;
}

export async function listActiveDelegations(db: Db, ctx: Ctx) {
  
    return govTwigga.listActiveDelegationsTwigga(ctx) as any;
}

export async function attendanceOverview(
  db: Db,
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  
    const dash = await import('./dashboards-twigga');
    return dash.attendanceOverviewTwigga(ctx, from, to) as any;
}

export async function participationHealth(db: Db, ctx: Ctx) {
  
    const dash = await import('./dashboards-twigga');
    return dash.participationHealthTwigga(ctx) as any;
}

export async function moneyFlow(db: Db, ctx: Ctx, from?: string, to?: string) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.moneyFlowTwigga(ctx, from, to) as any;
}

export async function pledgeSnapshot(db: Db, ctx: Ctx) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.pledgeSnapshotTwigga(ctx) as any;
}

export async function communicationsSnapshot(db: Db, ctx: Ctx) {
  
    const dash = await import('./dashboards-twigga');
    return dash.communicationsSnapshotTwigga(ctx) as any;
}

export async function insertBudget(db: Db, ctx: Ctx, body: CreateBudgetBody) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.insertBudgetTwigga(ctx, body) as any;
}

export async function getBudget(db: Db, ctx: Ctx, id: string) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.getBudgetRowTwigga(ctx, id) as any;
}

export async function listBudgets(db: Db, ctx: Ctx) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.listBudgetsTwigga(ctx) as any;
}

export async function listBudgetLines(db: Db, ctx: Ctx, budgetId: string) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.listBudgetLinesTwigga(ctx, budgetId) as any;
}

export async function setBudgetStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.setBudgetStatusTwigga(ctx, id, status) as any;
}

export async function budgetVsActual(db: Db, ctx: Ctx) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.budgetVsActualTwigga(ctx) as any;
}

export async function insertAppointmentRequest(
  db: Db,
  ctx: Ctx,
  body: CreateAppointmentRequestBody,
) {
  
    return govTwigga.insertAppointmentRequestTwigga(ctx, body) as any;
}

export async function getAppointmentRequest(db: Db, ctx: Ctx, id: string) {
  
    return govTwigga.getAppointmentRequestTwigga(ctx, id) as any;
}

export async function listAppointmentRequests(db: Db, ctx: Ctx, status = 'pending') {
  
    return govTwigga.listAppointmentRequestsTwigga(ctx, status) as any;
}

export async function decideAppointmentRequestRow(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'approved' | 'rejected',
  note: string | undefined,
  resultingAppointmentId?: string,
) {
  
    await govTwigga.decideAppointmentRequestRowTwigga(
      ctx,
      id,
      status,
      note,
      resultingAppointmentId,
    );
    return;
}

export async function insertMeetingMinutes(
  db: Db,
  ctx: Ctx,
  body: CreateMeetingMinutesBody,
) {
  
    return govTwigga.insertMeetingMinutesTwigga(ctx, body) as any;
}

export async function getMeetingMinutes(db: Db, ctx: Ctx, id: string) {
  
    return govTwigga.getMeetingMinutesTwigga(ctx, id) as any;
}

export async function listMeetingMinutes(db: Db, ctx: Ctx) {
  
    return govTwigga.listMeetingMinutesTwigga(ctx) as any;
}

export async function insertSavedReport(
  db: Db,
  ctx: Ctx,
  body: CreateSavedReportBody,
) {
  
    return govTwigga.insertSavedReportTwigga(ctx, body) as any;
}

export async function listSavedReports(db: Db, ctx: Ctx) {
  
    return govTwigga.listSavedReportsTwigga(ctx) as any;
}

export async function getSavedReport(db: Db, ctx: Ctx, id: string) {
  
    return govTwigga.getSavedReportTwigga(ctx, id) as any;
}

function bandForRate(presentCount: number, sessionsHeld: number): AttendanceBand {
  if (sessionsHeld <= 0) return 'insufficient_data';
  const rate = presentCount / sessionsHeld;
  if (rate >= ATTENDANCE_BAND_THRESHOLDS.consistentMinRate) return 'consistent';
  if (rate >= ATTENDANCE_BAND_THRESHOLDS.irregularMinRate) return 'irregular';
  return 'missing';
}

/** R-SP-03 / R-UNIT-04 — engagement bands + open absence notices. */
export async function attendanceFollowUp(
  db: Db,
  ctx: Ctx,
  opts: { from?: string; to?: string; unitId?: string; followUpOnly?: boolean },
) {
  
    const dash = await import('./dashboards-twigga');
    return dash.attendanceFollowUpTwigga(ctx, opts) as any;
}

export async function unitRoster(db: Db, ctx: Ctx, unitId: string) {
  
    const dash = await import('./dashboards-twigga');
    return dash.unitRosterTwigga(ctx, unitId) as any;
}

export async function unitAttendanceSessions(
  db: Db,
  ctx: Ctx,
  unitId: string,
  from?: string,
  to?: string,
) {
  
    const dash = await import('./dashboards-twigga');
    return dash.unitAttendanceSessionsTwigga(ctx, unitId, from, to) as any;
}

export async function trialBalance(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.trialBalanceTwigga(ctx, from, to) as any;
}

