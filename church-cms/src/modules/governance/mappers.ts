import type {
  approvalRequests,
  budgetLines,
  budgets,
  expenses,
} from '@/modules/finance/db-schema';
import type { delegations } from '@/modules/organisation/db-schema';
import type {
  appointmentRequests,
  meetingMinutes,
  savedReports,
} from './db-schema';

type Expense = typeof expenses.$inferSelect;
type Approval = typeof approvalRequests.$inferSelect;
type Delegation = typeof delegations.$inferSelect;
type Budget = typeof budgets.$inferSelect;
type BudgetLine = typeof budgetLines.$inferSelect;
type AppointmentRequest = typeof appointmentRequests.$inferSelect;
type Minutes = typeof meetingMinutes.$inferSelect;
type SavedReport = typeof savedReports.$inferSelect;

export interface LatestApprovalFeedback {
  approvalId: string;
  approvalStatus: string;
  action: string | null;
  note: string | null;
  actedAt: string | null;
  actorName: string | null;
}

export function toExpenseResponse(
  row: Expense,
  latestApproval?: LatestApprovalFeedback | null,
) {
  return {
    id: row.id,
    amountMinor: row.amountMinor,
    currency: row.currency,
    expenseDate: row.expenseDate,
    purpose: row.purpose,
    organisationalUnitId: row.organisationalUnitId,
    accountId: row.accountId,
    paymentAccountId: row.paymentAccountId,
    categoryId: row.categoryId,
    financialAccountId: row.financialAccountId,
    fundId: row.fundId,
    projectId: row.projectId,
    supplierId: row.supplierId,
    reimbursementPersonId: row.reimbursementPersonId,
    attachmentMediaId: row.attachmentMediaId,
    paymentAttachmentMediaId: row.paymentAttachmentMediaId,
    isRecurring: row.isRecurring,
    status: row.status,
    journalId: row.journalId,
    paymentMethod: row.paymentMethod,
    paymentReference: row.paymentReference,
    paidAt: row.paidAt?.toISOString() ?? null,
    paidBy: row.paidBy,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    latestApproval: latestApproval ?? null,
  };
}

export interface ApprovalActionItem {
  id: string;
  actorUserId: string;
  actorName: string | null;
  action: string;
  note: string | null;
  actedAt: string;
}

export interface ApprovalSubjectSummary {
  title: string;
  subtitle: string | null;
  amountMinor: number | null;
  currency: string | null;
  status: string | null;
  attachmentMediaId: string | null;
  missingAttachment: boolean;
  href: string | null;
}

export function toApprovalResponse(
  row: Approval,
  extras?: {
    requestedByName?: string | null;
    canCurrentUserDecide?: boolean;
    actions?: ApprovalActionItem[];
    subjectSummary?: ApprovalSubjectSummary | null;
  },
) {
  return {
    id: row.id,
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    requestedByUserId: row.requestedByUserId,
    requestedByName: extras?.requestedByName ?? null,
    status: row.status,
    currentStep: row.currentStep,
    submissionNote: row.submissionNote,
    attachmentMediaId: row.attachmentMediaId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canCurrentUserDecide: extras?.canCurrentUserDecide ?? false,
    actions: extras?.actions ?? [],
    subjectSummary: extras?.subjectSummary ?? null,
  };
}

export function toDelegationResponse(row: Delegation) {
  return {
    id: row.id,
    delegatorUserId: row.delegatorUserId,
    delegateUserId: row.delegateUserId,
    grants: row.grants as string[],
    effectiveFrom: row.effectiveFrom.toISOString(),
    effectiveTo: row.effectiveTo ? row.effectiveTo.toISOString() : null,
    status: row.status,
    reason: row.reason,
  };
}

export function toBudgetResponse(row: Budget, lines: BudgetLine[]) {
  return {
    id: row.id,
    financialYearId: row.financialYearId,
    fundId: row.fundId,
    organisationalUnitId: row.organisationalUnitId,
    name: row.name,
    periodKind: row.periodKind,
    periodKey: row.periodKey,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    status: row.status,
    lines: lines.map((l) => ({
      id: l.id,
      accountId: l.accountId,
      amountMinor: l.amountMinor,
    })),
    plannedMinor: lines.reduce((sum, l) => sum + l.amountMinor, 0),
  };
}

export function toAppointmentRequestResponse(row: AppointmentRequest) {
  return {
    id: row.id,
    positionId: row.positionId,
    personId: row.personId,
    organisationalUnitId: row.organisationalUnitId,
    requestedByUserId: row.requestedByUserId,
    status: row.status,
    reason: row.reason,
    decisionNote: row.decisionNote,
    decidedByUserId: row.decidedByUserId,
    resultingAppointmentId: row.resultingAppointmentId,
  };
}

export function toMeetingMinutesResponse(row: Minutes) {
  return {
    id: row.id,
    organisationalUnitId: row.organisationalUnitId,
    title: row.title,
    meetingDate: row.meetingDate,
    body: row.body,
    attendees: row.attendees as unknown[],
    status: row.status,
  };
}

export function toSavedReportResponse(row: SavedReport) {
  return {
    id: row.id,
    name: row.name,
    reportId: row.reportId,
    filters: row.filters as Record<string, unknown>,
    createdByUserId: row.createdByUserId,
  };
}
