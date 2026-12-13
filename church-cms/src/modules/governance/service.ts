/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
import { can } from '@/modules/access-control/can';
import { assertAssignerMayGrantPermissions } from '@/modules/access-control/delegation';
import { getChurchSettings } from '@/modules/churches/repository';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import {
  getFinanceCategory,
  getFinancialAccount,
  getFund,
  getProject,
  setProjectLifecycleStatus,
} from '@/modules/finance/repository';
import { isRestrictedLikeFundType } from '@/modules/finance/fund-guards';
import {
  accountActivityFromPosted,
  budgetVsActualFromPosted,
  cashFlowFromPosted,
  fundBalancesFromPosted,
  incomeExpenditureFromPosted,
  projectFinancialReport,
  statementOfFinancialPosition,
} from '@/modules/finance/report-queries';
import { postApprovedExpense } from '@/modules/finance/service';
import {
  applyAnnouncementApprovalDecision,
  withdrawSubmittedAnnouncement,
} from '@/modules/messaging/service';
import {
  applyPastoralContentApprovalDecision,
  withdrawSubmittedPastoralContent,
} from '@/modules/pastoral/service';
import { getPersonInChurch } from '@/modules/people/repository';
import {
  countActiveAppointmentsForPosition,
  getPositionById,
  getUnitById,
  insertAppointment,
} from '@/modules/organisation/repository';
import { REPORT_CATALOGUE } from './constants';
import {
  toApprovalResponse,
  toAppointmentRequestResponse,
  toBudgetResponse,
  toDelegationResponse,
  toExpenseResponse,
  toMeetingMinutesResponse,
  toSavedReportResponse,
  type ApprovalActionItem,
  type LatestApprovalFeedback,
} from './mappers';
import {
  assertCanApproveBudgets,
  assertCanApproveDisbursement,
  assertCanDecideAppointment,
  assertCanManageDelegations,
  assertCanPayDisbursement,
  assertCanReadApprovals,
  assertCanReadBudgets,
  assertCanReadLeadershipReports,
  assertCanReadMinutes,
  assertCanRequestAppointment,
  assertCanRequestDisbursement,
  assertCanRunReport,
  canRunReport,
  assertCanWriteBudgets,
  assertCanWriteMinutes,
  assertCanReadExpenses,
  grantsNotHeld,
} from './policies';
import type {
  CancelApprovalBody,
  CreateAppointmentRequestBody,
  CreateBudgetBody,
  CreateDelegationBody,
  CreateExpenseBody,
  CreateMeetingMinutesBody,
  CreateSavedReportBody,
  DecideAppointmentRequestBody,
  DecideApprovalBody,
  ListApprovalsQuery,
  ListExpensesQuery,
  ListDelegationsQuery,
  PayExpenseBody,
  ReportQuery,
  SubmitApprovalBody,
  UpdateExpenseBody,
} from './schemas';
import {
  approverPermissionsForSubject,
  canActorDecideSubject,
  emitWorkflowNotifications,
  findUsersWithAnyPermission,
  resolveChurchUserNames,
} from './workflow-notifications';
import * as repo from './repository';

export async function createExpense(ctx: Ctx, body: CreateExpenseBody) {
  assertCanRequestDisbursement(ctx);
  const db = getDb();
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }

  let accountId = body.accountId;
  let paymentAccountId = body.paymentAccountId;
  let fundId = body.fundId;

  if (body.categoryId) {
    const cat = await getFinanceCategory(db, ctx, body.categoryId);
    if (!cat || cat.kind !== 'expense') throw notFound();
    if (!accountId) accountId = cat.defaultAccountId;
    if (!fundId && cat.defaultFundId) fundId = cat.defaultFundId;
  }
  if (body.financialAccountId) {
    const fa = await getFinancialAccount(db, ctx, body.financialAccountId);
    if (!fa) throw notFound();
    if (!paymentAccountId) paymentAccountId = fa.ledgerAccountId;
  }
  if (body.projectId) {
    const project = await getProject(db, ctx, body.projectId);
    if (!project) throw notFound();
    if (project.status !== 'active') {
      throw conflict('Expenses can only be linked to active projects.');
    }
    if (!fundId && project.fundId) fundId = project.fundId;
    if (project.fundId && fundId && fundId !== project.fundId) {
      const projectFund = await getFund(db, ctx, project.fundId);
      if (projectFund && isRestrictedLikeFundType(projectFund.fundType)) {
        throw conflict(
          'Restricted project funds cannot be redirected on an expense. Use the project fund.',
        );
      }
    }
  }

  const resolved: CreateExpenseBody = {
    ...body,
    accountId,
    paymentAccountId,
    fundId,
  };
  const id = await repo.insertExpense(db, ctx, resolved);
  await writeAudit(db, ctx, {
    action: 'governance.expense.created',
    entityType: 'expense',
    entityId: id,
  });
  const row = await repo.getExpense(db, ctx, id);
  if (!row) throw notFound();
  return toExpenseResponse(row);
}

export async function updateExpense(
  ctx: Ctx,
  expenseId: string,
  body: UpdateExpenseBody,
) {
  assertCanRequestDisbursement(ctx);
  const db = getDb();
  const existing = await repo.getExpense(db, ctx, expenseId);
  if (!existing) throw notFound();
  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw conflict('Only draft or rejected expenses can be edited.');
  }
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }

  let accountId = body.accountId;
  let paymentAccountId = body.paymentAccountId;
  let fundId = body.fundId;

  if (body.categoryId) {
    const cat = await getFinanceCategory(db, ctx, body.categoryId);
    if (!cat || cat.kind !== 'expense') throw notFound();
    if (accountId === undefined) accountId = cat.defaultAccountId;
    if (fundId === undefined && cat.defaultFundId) fundId = cat.defaultFundId;
  }
  if (body.financialAccountId) {
    const fa = await getFinancialAccount(db, ctx, body.financialAccountId);
    if (!fa) throw notFound();
    if (paymentAccountId === undefined) paymentAccountId = fa.ledgerAccountId;
  }

  await repo.updateExpense(db, ctx, expenseId, {
    ...body,
    ...(accountId !== undefined ? { accountId } : {}),
    ...(paymentAccountId !== undefined ? { paymentAccountId } : {}),
    ...(fundId !== undefined ? { fundId } : {}),
    status: 'draft',
  });
  await writeAudit(db, ctx, {
    action: 'governance.expense.updated',
    entityType: 'expense',
    entityId: expenseId,
  });
  const updated = await repo.getExpense(db, ctx, expenseId);
  if (!updated) throw notFound();
  return toExpenseResponse(updated);
}

export async function listExpenses(ctx: Ctx, query: ListExpensesQuery) {
  assertCanReadExpenses(ctx);
  const db = getDb();
  const rows = await repo.listExpenses(db, ctx, query);
  const approvals = await repo.listApprovalsForSubjects(
    db,
    ctx,
    'expense',
    rows.map((r: any) => r.id),
  );
  const latestByExpense = new Map<string, (typeof approvals)[number]>();
  for (const a of approvals) {
    if (!latestByExpense.has(a.subjectId)) {
      latestByExpense.set(a.subjectId, a);
    }
  }
  const actions = await repo.listApprovalActionsForRequests(
    db,
    [...latestByExpense.values()].map((a) => a.id),
    ctx,
  );
  const userNames = await resolveChurchUserNames(
    db,
    ctx.churchId,
    actions.map((a: any) => a.actorUserId),
  );
  const lastActionByApproval = new Map<string, (typeof actions)[number]>();
  for (const act of actions) {
    lastActionByApproval.set(act.approvalRequestId, act);
  }

  return {
    data: rows.map((r: any) => {
      const app = latestByExpense.get(r.id);
      let feedback: LatestApprovalFeedback | null = null;
      if (app) {
        const lastAct = lastActionByApproval.get(app.id);
        feedback = {
          approvalId: app.id,
          approvalStatus: app.status,
          action: lastAct?.action ?? null,
          note: lastAct?.note ?? app.submissionNote ?? null,
          actedAt: lastAct?.actedAt.toISOString() ?? null,
          actorName: lastAct ? (userNames.get(lastAct.actorUserId) ?? null) : null,
        };
      }
      return toExpenseResponse(r, feedback);
    }),
  };
}

async function financeApprovalCaps(ctx: Ctx) {
  const settingsRow = await getChurchSettings(getDb(), ctx);
  const raw =
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const thresholds = resolveChurchSettings(raw).thresholds;
  return {
    expenseAutoApproveMaxMinor: thresholds.expenseAutoApproveMaxMinor,
    budgetAutoApproveMaxMinor: thresholds.budgetAutoApproveMaxMinor,
    expenseReceiptRequiredMinMinor: thresholds.expenseReceiptRequiredMinMinor,
  };
}

export async function submitExpense(
  ctx: Ctx,
  expenseId: string,
  body: SubmitApprovalBody = {},
) {
  assertCanRequestDisbursement(ctx);
  const db = getDb();
  const expense = await repo.getExpense(db, ctx, expenseId);
  if (!expense) throw notFound();
  if (expense.status !== 'draft' && expense.status !== 'rejected') {
    throw conflict('Only draft or rejected expenses can be submitted for approval.');
  }
  const existingPending = await repo.findPendingApprovalBySubject(
    db,
    ctx,
    'expense',
    expenseId,
  );
  if (existingPending) {
    throw conflict('This expense is already awaiting approval.');
  }

  const effectiveAttachment =
    body.attachmentMediaId ?? expense.attachmentMediaId ?? undefined;
  if (body.attachmentMediaId && body.attachmentMediaId !== expense.attachmentMediaId) {
    await repo.updateExpense(db, ctx, expenseId, {
      attachmentMediaId: body.attachmentMediaId,
    });
  }

  const caps = await financeApprovalCaps(ctx);
  if (
    caps.expenseReceiptRequiredMinMinor != null &&
    expense.amountMinor >= caps.expenseReceiptRequiredMinMinor &&
    !effectiveAttachment
  ) {
    throw validationFailed([
      {
        field: 'attachmentMediaId',
        code: 'required',
        message:
          'A supporting receipt or invoice is required before submitting expenses of this amount.',
      },
    ]);
  }

  const autoApprove =
    caps.expenseAutoApproveMaxMinor != null &&
    expense.amountMinor <= caps.expenseAutoApproveMaxMinor;

  const approvalId = await repo.insertApprovalRequest(
    db,
    ctx,
    'expense',
    expenseId,
    {
      submissionNote: body.submissionNote,
      attachmentMediaId: effectiveAttachment,
    },
  );

  if (autoApprove) {
    // Dual-control inbox skipped under church threshold; pay step still required.
    await repo.recordApprovalDecision(
      db,
      ctx,
      approvalId,
      'approve',
      'Auto-approved under church threshold',
    );
    await repo.setExpenseStatus(db, ctx, expenseId, 'approved');
    await writeAudit(db, ctx, {
      action: 'governance.expense.auto_approved',
      entityType: 'expense',
      entityId: expenseId,
      metadata: {
        approvalRequestId: approvalId,
        thresholdMinor: caps.expenseAutoApproveMaxMinor,
        amountMinor: expense.amountMinor,
      },
    });
  } else {
    await repo.setExpenseStatus(db, ctx, expenseId, 'pending_approval');
    await writeAudit(db, ctx, {
      action: 'governance.expense.submitted',
      entityType: 'expense',
      entityId: expenseId,
      metadata: { approvalRequestId: approvalId },
    });
    void (async () => {
      const approvers = await findUsersWithAnyPermission(
        db,
        ctx.churchId,
        approverPermissionsForSubject('expense'),
        [ctx.actor.userAccountId],
      );
      await emitWorkflowNotifications({
        ctx,
        recipientUserIds: approvers,
        kind: 'approval_requested',
        tone: 'warning',
        title: `Disbursement awaiting approval: ${expense.purpose ?? 'Expense'}`,
        body:
          body.submissionNote?.slice(0, 180) ??
          `${expense.currency} ${(expense.amountMinor / 1).toLocaleString()} · ${expense.expenseDate}`,
        href: `/admin/approvals?inspect=${approvalId}`,
        subjectType: 'expense',
        subjectId: expenseId,
        sms: { type: 'review_needed', kindLabel: 'disbursement' },
      });
    })();
  }

  const row = await repo.getExpense(db, ctx, expenseId);
  if (!row) throw notFound();
  return {
    expense: toExpenseResponse(row),
    approvalRequestId: approvalId,
    autoApproved: autoApprove,
  };
}

async function enrichApprovalRows(
  ctx: Ctx,
  rows: Awaited<ReturnType<typeof repo.listApprovalRequests>>,
) {
  const db = getDb();
  if (rows.length === 0) return [];
  const [actionRows, summaries] = await Promise.all([
    repo.listApprovalActionsForRequests(
      db,
      rows.map((r: any) => r.id),
      ctx,
    ),
    repo.resolveApprovalSubjectSummaries(db, ctx, rows),
  ]);

  const userIds = new Set<string>();
  for (const r of rows) userIds.add(r.requestedByUserId);
  for (const a of actionRows) userIds.add(a.actorUserId);
  const nameMap = await resolveChurchUserNames(db, ctx.churchId, [...userIds]);

  const actionsByApproval = new Map<string, ApprovalActionItem[]>();
  for (const act of actionRows) {
    const list = actionsByApproval.get(act.approvalRequestId) ?? [];
    list.push({
      id: act.id,
      actorUserId: act.actorUserId,
      actorName: nameMap.get(act.actorUserId) ?? null,
      action: act.action,
      note: act.note,
      actedAt: act.actedAt.toISOString(),
    });
    actionsByApproval.set(act.approvalRequestId, list);
  }

  return rows.map((row: any) => {
    const rawSummary = summaries.get(`${row.subjectType}:${row.subjectId}`) ?? null;
    const mergedSummary = rawSummary
      ? {
          ...rawSummary,
          attachmentMediaId:
            rawSummary.attachmentMediaId ?? row.attachmentMediaId ?? null,
          missingAttachment:
            rawSummary.missingAttachment && !row.attachmentMediaId,
        }
      : null;

    const canDecide =
      row.status === 'pending' &&
      row.requestedByUserId !== ctx.actor.userAccountId &&
      canActorDecideSubject(ctx, row.subjectType);

    return toApprovalResponse(row, {
      requestedByName: nameMap.get(row.requestedByUserId) ?? null,
      canCurrentUserDecide: canDecide,
      actions: actionsByApproval.get(row.id) ?? [],
      subjectSummary: mergedSummary,
    });
  });
}

export async function listApprovalRequests(ctx: Ctx, query: ListApprovalsQuery) {
  assertCanReadApprovals(ctx);
  const rows = await repo.listApprovalRequests(getDb(), ctx, query);
  return { data: await enrichApprovalRows(ctx, rows) };
}

export async function getApprovalRequestDetail(ctx: Ctx, approvalId: string) {
  assertCanReadApprovals(ctx);
  const row = await repo.getApprovalRequest(getDb(), ctx, approvalId);
  if (!row) throw notFound();
  const [enriched] = await enrichApprovalRows(ctx, [row]);
  if (!enriched) throw notFound();
  return enriched;
}

export async function decideApproval(
  ctx: Ctx,
  approvalId: string,
  body: DecideApprovalBody,
) {
  const db = getDb();
  const approval = await repo.getApprovalRequest(db, ctx, approvalId);
  if (!approval) throw notFound();
  if (approval.status !== 'pending') {
    throw conflict('Approval request is already decided.');
  }

  if (body.action === 'request_changes' && !body.note?.trim()) {
    throw validationFailed([
      {
        field: 'note',
        code: 'required',
        message: 'Explain what changes or supporting documents are needed.',
      },
    ]);
  }

  if (approval.subjectType === 'expense') {
    assertCanApproveDisbursement(ctx);
  } else if (approval.subjectType === 'budget') {
    assertCanApproveBudgets(ctx);
  } else if (approval.subjectType === 'announcement') {
    if (!can(ctx, 'announcements:publish')) throw forbidden();
  } else if (approval.subjectType === 'pastoral_content') {
    if (
      !can(ctx, 'pastoral_content:approve') &&
      !can(ctx, 'pastoral_content:publish')
    ) {
      throw forbidden();
    }
  } else if (approval.subjectType === 'project') {
    if (!can(ctx, 'projects:write') && !can(ctx, 'disbursements:approve')) {
      throw forbidden();
    }
  } else {
    assertCanReadApprovals(ctx);
  }

  // Dual control: requester cannot approve or decide their own request
  if (approval.requestedByUserId === ctx.actor.userAccountId) {
    throw forbidden('You cannot decide on a request you submitted.');
  }

  await repo.recordApprovalDecision(db, ctx, approvalId, body.action, body.note);

  if (approval.subjectType === 'expense') {
    if (body.action === 'approve') {
      // Approve only — payment / ledger post is a separate pay step (FIN-EXP-01).
      await repo.setExpenseStatus(db, ctx, approval.subjectId, 'approved');
    } else if (body.action === 'request_changes') {
      await repo.setExpenseStatus(db, ctx, approval.subjectId, 'draft');
    } else {
      await repo.setExpenseStatus(db, ctx, approval.subjectId, 'rejected');
    }
  } else if (approval.subjectType === 'budget') {
    await repo.setBudgetStatus(
      db,
      ctx,
      approval.subjectId,
      body.action === 'approve'
        ? 'approved'
        : body.action === 'request_changes'
          ? 'draft'
          : 'rejected',
    );
  } else if (approval.subjectType === 'announcement') {
    await applyAnnouncementApprovalDecision(ctx, approval.subjectId, body.action);
  } else if (approval.subjectType === 'pastoral_content') {
    await applyPastoralContentApprovalDecision(
      ctx,
      approval.subjectId,
      body.action,
    );
  } else if (approval.subjectType === 'project') {
    const project = await getProject(db, ctx, approval.subjectId);
    if (!project) throw notFound();
    if (project.status !== 'pending_approval') {
      throw conflict('Project is not awaiting approval.');
    }
    if (body.action === 'approve') {
      await setProjectLifecycleStatus(db, ctx, approval.subjectId, 'active', {
        publishedAt: new Date(),
      });
    } else {
      await setProjectLifecycleStatus(db, ctx, approval.subjectId, 'draft');
    }
  }

  await writeAudit(db, ctx, {
    action: `governance.approval.${body.action}`,
    entityType: 'approval_request',
    entityId: approvalId,
    metadata: {
      subjectType: approval.subjectType,
      subjectId: approval.subjectId,
      note: body.note ?? null,
    },
  });

  const updated = await repo.getApprovalRequest(db, ctx, approvalId);
  if (!updated) throw notFound();
  const [enriched] = await enrichApprovalRows(ctx, [updated]);

  void (async () => {
    const label = enriched?.subjectSummary?.title ?? approval.subjectType;
    const href = enriched?.subjectSummary?.href ?? `/admin/approvals?inspect=${approvalId}`;
    const statusLabel =
      body.action === 'approve'
        ? 'approved'
        : body.action === 'request_changes'
          ? 'changes requested'
          : 'rejected';
    await emitWorkflowNotifications({
      ctx,
      recipientUserIds: [approval.requestedByUserId],
      kind: `approval_${body.action === 'approve' ? 'approved' : body.action === 'request_changes' ? 'changes_requested' : 'rejected'}`,
      tone:
        body.action === 'approve'
          ? 'success'
          : body.action === 'request_changes'
            ? 'warning'
            : 'danger',
      title:
        body.action === 'approve'
          ? `Approved: ${label}`
          : body.action === 'request_changes'
            ? `Changes requested: ${label}`
            : `Rejected: ${label}`,
      body:
        body.note?.slice(0, 240) ??
        (body.action === 'approve'
          ? 'Your submission has been approved and is ready for the next step.'
          : 'Open the item to review feedback.'),
      href,
      subjectType: approval.subjectType,
      subjectId: approval.subjectId,
      sms: {
        type: 'decision',
        kindLabel: approval.subjectType.replace(/_/g, ' '),
        statusLabel,
      },
    });
  })();

  return enriched ?? toApprovalResponse(updated);
}

export async function withdrawApprovalRequest(
  ctx: Ctx,
  approvalId: string,
  body: CancelApprovalBody = {},
) {
  const db = getDb();
  const approval = await repo.getApprovalRequest(db, ctx, approvalId);
  if (!approval) throw notFound();
  if (approval.status !== 'pending') {
    throw conflict('Only pending approval requests can be withdrawn.');
  }
  if (
    approval.requestedByUserId !== ctx.actor.userAccountId &&
    !can(ctx, 'church:update') &&
    !can(ctx, 'roles:assign')
  ) {
    throw forbidden('Only the requester may withdraw this submission.');
  }

  await repo.cancelApprovalRequest(db, ctx, approvalId, body.note);

  if (approval.subjectType === 'expense') {
    await repo.setExpenseStatus(db, ctx, approval.subjectId, 'draft');
  } else if (approval.subjectType === 'budget') {
    await repo.setBudgetStatus(db, ctx, approval.subjectId, 'draft');
  } else if (approval.subjectType === 'project') {
    await setProjectLifecycleStatus(db, ctx, approval.subjectId, 'draft');
  } else if (approval.subjectType === 'announcement') {
    await withdrawSubmittedAnnouncement(ctx, approval.subjectId);
  } else if (approval.subjectType === 'pastoral_content') {
    await withdrawSubmittedPastoralContent(ctx, approval.subjectId);
  }

  await writeAudit(db, ctx, {
    action: 'governance.approval.withdrawn',
    entityType: 'approval_request',
    entityId: approvalId,
    metadata: {
      subjectType: approval.subjectType,
      subjectId: approval.subjectId,
      note: body.note ?? null,
    },
  });

  const updated = await repo.getApprovalRequest(db, ctx, approvalId);
  if (!updated) throw notFound();
  const [enriched] = await enrichApprovalRows(ctx, [updated]);
  return enriched ?? toApprovalResponse(updated);
}

function reportEnvelope(reportId: keyof typeof REPORT_CATALOGUE, data: unknown) {
  const meta = REPORT_CATALOGUE[reportId];
  return {
    reportId,
    name: meta.name,
    audience: meta.audience,
    generatedAt: new Date().toISOString(),
    data,
  };
}

export async function listReportCatalogue(ctx: Ctx) {
  assertCanReadLeadershipReports(ctx);
  return {
    data: Object.entries(REPORT_CATALOGUE)
      .filter(([id]) => canRunReport(ctx, id))
      .map(([id, meta]) => ({
        id,
        ...meta,
      })),
  };
}

export async function getLeadershipReport(
  ctx: Ctx,
  reportId: string,
  query: ReportQuery,
) {
  assertCanReadLeadershipReports(ctx);
  assertCanRunReport(ctx, reportId);
  const db = getDb();

  if (reportId === 'R-SP-01') {
    const byStatus = await repo.countMembershipsByStatus(db, ctx);
    const queues = await repo.countPending(db, ctx);
    return reportEnvelope('R-SP-01', {
      membership: {
        active: byStatus.active ?? 0,
        visitor: byStatus.visitor ?? 0,
        inactive: byStatus.inactive ?? 0,
      },
      openApprovalQueues: queues,
    });
  }

  if (reportId === 'R-SP-02') {
    const data = await repo.attendanceOverview(db, ctx, query.from, query.to);
    return reportEnvelope('R-SP-02', data);
  }

  if (reportId === 'R-SP-03') {
    if (!can(ctx, 'attendance:stats_leadership') && !can(ctx, 'memberships:read')) {
      throw forbidden();
    }
    const data = await repo.attendanceFollowUp(db, ctx, {
      from: query.from,
      to: query.to,
      unitId: query.unitId,
      followUpOnly: true,
    });
    await writeAudit(db, ctx, {
      action: 'governance.report.follow_up.read',
      entityType: 'report',
      metadata: { reportId: 'R-SP-03' },
    });
    return reportEnvelope('R-SP-03', data);
  }

  if (reportId === 'R-SP-04') {
    const data = await repo.participationHealth(db, ctx);
    return reportEnvelope('R-SP-04', data);
  }

  if (reportId === 'R-SP-05') {
    const data = await repo.moneyFlow(db, ctx, query.from, query.to);
    return reportEnvelope(reportId, data);
  }

  if (reportId === 'R-SP-06') {
    const rows = await repo.listActiveDelegations(db, ctx);
    return reportEnvelope('R-SP-06', { active: rows.map(toDelegationResponse) });
  }

  if (reportId === 'R-ADM-01') {
    const byStatus = await repo.countMembershipsByStatus(db, ctx);
    const queues = await repo.countPending(db, ctx);
    return reportEnvelope('R-ADM-01', {
      visitors: byStatus.visitor ?? 0,
      pendingMembershipApplications: queues.membershipApplications,
      pendingParticipationRequests: queues.participationRequests,
    });
  }

  if (reportId === 'R-ADM-03') {
    const data = await repo.communicationsSnapshot(db, ctx);
    return reportEnvelope('R-ADM-03', data);
  }

  if (reportId === 'R-UNIT-01') {
    if (!query.unitId) {
      throw validationFailed([
        { field: 'unitId', code: 'required', message: 'unitId is required for unit roster' },
      ]);
    }
    if (!can(ctx, 'units:read') && !can(ctx, 'participations:read')) throw forbidden();
    const unit = await getUnitById(db, ctx, query.unitId);
    if (!unit) throw notFound();
    const data = await repo.unitRoster(db, ctx, query.unitId);
    return reportEnvelope('R-UNIT-01', { unitId: query.unitId, ...data });
  }

  if (reportId === 'R-UNIT-02') {
    const queues = await repo.countPending(db, ctx);
    const health = await repo.participationHealth(db, ctx);
    return reportEnvelope('R-UNIT-02', {
      pendingParticipationRequests: queues.participationRequests,
      pendingJoinsByUnit: health.pendingJoinsByUnit,
    });
  }

  if (reportId === 'R-UNIT-03') {
    if (!query.unitId) {
      throw validationFailed([
        {
          field: 'unitId',
          code: 'required',
          message: 'unitId is required for unit attendance',
        },
      ]);
    }
    if (!can(ctx, 'attendance:read') && !can(ctx, 'units:read')) throw forbidden();
    const unit = await getUnitById(db, ctx, query.unitId);
    if (!unit) throw notFound();
    const data = await repo.unitAttendanceSessions(
      db,
      ctx,
      query.unitId,
      query.from,
      query.to,
    );
    return reportEnvelope('R-UNIT-03', { unitId: query.unitId, ...data });
  }

  if (reportId === 'R-UNIT-04') {
    if (!query.unitId) {
      throw validationFailed([
        {
          field: 'unitId',
          code: 'required',
          message: 'unitId is required for unit engagement',
        },
      ]);
    }
    if (
      !can(ctx, 'attendance:stats_leadership') &&
      !can(ctx, 'units:read') &&
      !can(ctx, 'participations:read')
    ) {
      throw forbidden();
    }
    const unit = await getUnitById(db, ctx, query.unitId);
    if (!unit) throw notFound();
    const data = await repo.attendanceFollowUp(db, ctx, {
      from: query.from,
      to: query.to,
      unitId: query.unitId,
      followUpOnly: true,
    });
    return reportEnvelope('R-UNIT-04', { unitId: query.unitId, ...data });
  }

  if (reportId === 'R-FIN-01') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    if (!query.from || !query.to) {
      throw validationFailed([
        {
          field: 'from',
          code: 'required',
          message: 'from and to are required for trial balance',
        },
      ]);
    }
    const data = await repo.trialBalance(db, ctx, query.from, query.to);
    return reportEnvelope('R-FIN-01', data);
  }

  if (reportId === 'R-FIN-02') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    const funds = await fundBalancesFromPosted(db, ctx, query.from, query.to);
    return reportEnvelope('R-FIN-02', {
      source: 'posted_journals',
      from: query.from ?? null,
      to: query.to ?? null,
      funds,
    });
  }

  if (reportId === 'R-FIN-03') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    if (!query.from || !query.to) {
      throw validationFailed([
        {
          field: 'from',
          code: 'required',
          message: 'from and to are required for income & expenditure',
        },
      ]);
    }
    const data = await incomeExpenditureFromPosted(db, ctx, query.from, query.to);
    return reportEnvelope('R-FIN-03', data);
  }

  if (reportId === 'R-FIN-04') {
    const data = await repo.moneyFlow(db, ctx, query.from, query.to);
    return reportEnvelope('R-FIN-04', {
      disbursementsByStatus: data.disbursementsByStatus,
    });
  }

  if (reportId === 'R-FIN-05') {
    const data = await repo.pledgeSnapshot(db, ctx);
    return reportEnvelope('R-FIN-05', { byStatus: data });
  }

  if (reportId === 'R-FIN-06') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'budgets:read')) {
      throw forbidden();
    }
    const budgets = await budgetVsActualFromPosted(db, ctx, query.unitId);
    return reportEnvelope('R-FIN-06', {
      source: 'posted_journals',
      budgets,
    });
  }

  if (reportId === 'R-FIN-07') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    if (!query.accountId || !query.from || !query.to) {
      throw validationFailed([
        {
          field: 'accountId',
          code: 'required',
          message: 'accountId, from and to are required for account activity',
        },
      ]);
    }
    const data = await accountActivityFromPosted(
      db,
      ctx,
      query.accountId,
      query.from,
      query.to,
    );
    return reportEnvelope('R-FIN-07', data);
  }

  if (reportId === 'R-FIN-08') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    const asOf = query.asOf ?? query.to;
    if (!asOf) {
      throw validationFailed([
        {
          field: 'asOf',
          code: 'required',
          message: 'asOf (or to) is required for statement of financial position',
        },
      ]);
    }
    const data = await statementOfFinancialPosition(db, ctx, asOf);
    return reportEnvelope('R-FIN-08', data);
  }

  if (reportId === 'R-FIN-09') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'journals:read')) {
      throw forbidden();
    }
    if (!query.from || !query.to) {
      throw validationFailed([
        {
          field: 'from',
          code: 'required',
          message: 'from and to are required for cash flow',
        },
      ]);
    }
    const data = await cashFlowFromPosted(db, ctx, query.from, query.to);
    return reportEnvelope('R-FIN-09', data);
  }

  if (reportId === 'R-FIN-10') {
    if (!can(ctx, 'finance_reports:read') && !can(ctx, 'projects:read')) {
      throw forbidden();
    }
    const projects = await projectFinancialReport(db, ctx, query.projectId);
    return reportEnvelope('R-FIN-10', { projects });
  }

  if (reportId === 'R-FIN-11') {
    if (
      !can(ctx, 'finance_reports:read') &&
      !can(ctx, 'budgets:read') &&
      !can(ctx, 'projects:read')
    ) {
      throw forbidden();
    }
    if (!query.unitId) {
      throw validationFailed([
        {
          field: 'unitId',
          code: 'required',
          message: 'unitId is required for ministry financial report',
        },
      ]);
    }
    const budgets = await budgetVsActualFromPosted(db, ctx, query.unitId);
    const projects = (await projectFinancialReport(db, ctx)).filter(
      (p) => p.organisationalUnitId === query.unitId,
    );
    return reportEnvelope('R-FIN-11', {
      organisationalUnitId: query.unitId,
      source: 'posted_journals',
      privacyNote:
        'Excludes individual tithe attribution and Silent Ministry Partnership identities.',
      budgets,
      projects,
    });
  }

  throw validationFailed([
    {
      field: 'reportId',
      code: 'unsupported',
      message: `Report ${reportId} is not implemented yet`,
    },
  ]);
}

export async function listDelegations(ctx: Ctx, query: ListDelegationsQuery) {
  assertCanManageDelegations(ctx);
  const rows = await repo.listDelegations(getDb(), ctx, query);
  return { data: rows.map(toDelegationResponse) };
}

export async function createDelegation(ctx: Ctx, body: CreateDelegationBody) {
  assertCanManageDelegations(ctx);
  const notHeld = grantsNotHeld(ctx, body.grants);
  if (notHeld.length > 0) {
    throw validationFailed([
      {
        field: 'grants',
        code: 'not_held',
        message: `You can only delegate permissions you hold yourself (not held: ${notHeld.join(', ')}).`,
      },
    ]);
  }
  if (body.delegateUserId === ctx.actor.userAccountId) {
    throw validationFailed([
      {
        field: 'delegateUserId',
        code: 'invalid',
        message: 'Cannot delegate to yourself',
      },
    ]);
  }
  if (body.effectiveTo && body.effectiveTo < body.effectiveFrom) {
    throw validationFailed([
      {
        field: 'effectiveTo',
        code: 'invalid_range',
        message: 'effectiveTo must be on or after effectiveFrom',
      },
    ]);
  }
  assertAssignerMayGrantPermissions(ctx, body.grants);

  const db = getDb();
  const id = await repo.insertDelegation(db, ctx, body);
  await writeAudit(db, ctx, {
    action: 'governance.delegation.created',
    entityType: 'delegation',
    entityId: id,
    metadata: { grants: body.grants },
  });
  const row = await repo.getDelegation(db, ctx, id);
  if (!row) throw notFound();
  return toDelegationResponse(row);
}

export async function revokeDelegation(ctx: Ctx, id: string) {
  assertCanManageDelegations(ctx);
  const db = getDb();
  const existing = await repo.getDelegation(db, ctx, id);
  if (!existing) throw notFound();
  if (existing.status === 'revoked' || existing.status === 'ended') {
    throw conflict('Delegation is already closed.');
  }
  await repo.revokeDelegation(db, ctx, id);
  await writeAudit(db, ctx, {
    action: 'governance.delegation.revoked',
    entityType: 'delegation',
    entityId: id,
  });
  const row = await repo.getDelegation(db, ctx, id);
  if (!row) throw notFound();
  return toDelegationResponse(row);
}

/**
 * Pay an approved expense: posts the ledger journal.
 * SoD: payer ≠ approver (FIN-EXP-01).
 */
export async function payExpense(
  ctx: Ctx,
  expenseId: string,
  body: PayExpenseBody = {},
) {
  assertCanPayDisbursement(ctx);
  const db = getDb();
  const expense = await repo.getExpense(db, ctx, expenseId);
  if (!expense) throw notFound();
  if (expense.journalId || expense.status === 'posted') {
    return toExpenseResponse(expense);
  }
  if (expense.status !== 'approved') {
    throw conflict('Only approved expenses can be paid.');
  }

  const approverId = await repo.findExpenseApproverUserId(db, ctx, expenseId);
  if (approverId && approverId === ctx.actor.userAccountId) {
    throw forbidden('You cannot pay an expense you approved.');
  }

  let paymentAccountId = expense.paymentAccountId ?? undefined;
  let financialAccountId = expense.financialAccountId ?? undefined;
  if (body.financialAccountId) {
    const fa = await getFinancialAccount(db, ctx, body.financialAccountId);
    if (!fa) throw notFound();
    financialAccountId = fa.id;
    paymentAccountId = fa.ledgerAccountId;
  }

  const forPost = {
    ...expense,
    paymentAccountId: paymentAccountId ?? null,
  };
  const posted = await postApprovedExpense(ctx, forPost);
  if (!posted.alreadyPosted) {
    await repo.linkExpenseJournal(db, ctx, expense.id, posted.journalId, {
      paymentMethod: body.paymentMethod,
      paymentReference: body.paymentReference,
      paymentAttachmentMediaId: body.paymentAttachmentMediaId,
      financialAccountId,
      paymentAccountId,
    });
  }
  await writeAudit(db, ctx, {
    action: 'governance.expense.paid',
    entityType: 'expense',
    entityId: expenseId,
    metadata: {
      journalId: posted.journalId,
      paymentMethod: body.paymentMethod ?? null,
    },
  });
  if (expense.createdBy) {
    void emitWorkflowNotifications({
      ctx,
      recipientUserIds: [expense.createdBy],
      kind: 'expense_paid',
      tone: 'success',
      title: `Disbursement paid & posted: ${expense.purpose ?? 'Expense'}`,
      body: body.paymentReference
        ? `Paid via ${body.paymentMethod ?? 'account'} · Ref ${body.paymentReference}`
        : 'Disbursement has been settled and posted to the ledger.',
      href: '/admin/finance/expenses',
      subjectType: 'expense',
      subjectId: expenseId,
    });
  }
  const row = await repo.getExpense(db, ctx, expenseId);
  if (!row) throw notFound();
  return toExpenseResponse(row);
}

/** @deprecated Prefer payExpense — kept as alias for /post route. */
export async function postExpense(ctx: Ctx, expenseId: string) {
  return payExpense(ctx, expenseId, {});
}

export async function createBudget(ctx: Ctx, body: CreateBudgetBody) {
  assertCanWriteBudgets(ctx);
  if (body.endsOn && body.startsOn && body.endsOn < body.startsOn) {
    throw validationFailed([
      {
        field: 'endsOn',
        code: 'invalid_range',
        message: 'endsOn must be on or after startsOn',
      },
    ]);
  }
  const db = getDb();
  const id = await repo.insertBudget(db, ctx, body);
  await writeAudit(db, ctx, {
    action: 'governance.budget.created',
    entityType: 'budget',
    entityId: id,
    metadata: { periodKind: body.periodKind, periodKey: body.periodKey },
  });
  return getBudget(ctx, id);
}

export async function getBudget(ctx: Ctx, id: string) {
  assertCanReadBudgets(ctx);
  const db = getDb();
  const row = await repo.getBudget(db, ctx, id);
  if (!row) throw notFound();
  const lines = await repo.listBudgetLines(db, ctx, id);
  return toBudgetResponse(row, lines);
}

export async function listBudgets(ctx: Ctx) {
  assertCanReadBudgets(ctx);
  const rows = await repo.listBudgets(getDb(), ctx);
  return {
    data: await Promise.all(
      rows.map(async (row: any) =>
        toBudgetResponse(row, await repo.listBudgetLines(getDb(), ctx, row.id)),
      ),
    ),
  };
}

export async function submitBudget(
  ctx: Ctx,
  budgetId: string,
  body: SubmitApprovalBody = {},
) {
  assertCanWriteBudgets(ctx);
  const db = getDb();
  const budget = await repo.getBudget(db, ctx, budgetId);
  if (!budget) throw notFound();
  if (budget.status !== 'draft' && budget.status !== 'rejected') {
    throw conflict('Only draft or rejected budgets can be submitted.');
  }
  const lines = await repo.listBudgetLines(db, ctx, budgetId);
  if (lines.length === 0) {
    throw conflict('Add at least one budget line before submitting.');
  }
  const plannedMinor = lines.reduce((s: any, l: any) => s + l.amountMinor, 0);
  const caps = await financeApprovalCaps(ctx);
  const autoApprove =
    caps.budgetAutoApproveMaxMinor != null &&
    plannedMinor <= caps.budgetAutoApproveMaxMinor;

  const approvalId = await repo.insertApprovalRequest(db, ctx, 'budget', budgetId, {
    submissionNote: body.submissionNote,
    attachmentMediaId: body.attachmentMediaId,
  });
  if (autoApprove) {
    await repo.recordApprovalDecision(
      db,
      ctx,
      approvalId,
      'approve',
      'Auto-approved under church threshold',
    );
    await repo.setBudgetStatus(db, ctx, budgetId, 'approved');
    await writeAudit(db, ctx, {
      action: 'governance.budget.auto_approved',
      entityType: 'budget',
      entityId: budgetId,
      metadata: {
        approvalRequestId: approvalId,
        thresholdMinor: caps.budgetAutoApproveMaxMinor,
        plannedMinor,
      },
    });
  } else {
    await repo.setBudgetStatus(db, ctx, budgetId, 'pending_approval');
    await writeAudit(db, ctx, {
      action: 'governance.budget.submitted',
      entityType: 'budget',
      entityId: budgetId,
      metadata: { approvalRequestId: approvalId },
    });
    void (async () => {
      const approvers = await findUsersWithAnyPermission(
        db,
        ctx.churchId,
        approverPermissionsForSubject('budget'),
        [ctx.actor.userAccountId],
      );
      await emitWorkflowNotifications({
        ctx,
        recipientUserIds: approvers,
        kind: 'approval_requested',
        tone: 'warning',
        title: `Budget awaiting approval: ${budget.name}`,
        body:
          body.submissionNote?.slice(0, 180) ??
          `${budget.periodKind} · ${budget.periodKey}`,
        href: `/admin/approvals?inspect=${approvalId}`,
        subjectType: 'budget',
        subjectId: budgetId,
        sms: { type: 'review_needed', kindLabel: 'budget' },
      });
    })();
  }
  return {
    budget: await getBudget(ctx, budgetId),
    approvalRequestId: approvalId,
    autoApproved: autoApprove,
  };
}

export async function createAppointmentRequest(
  ctx: Ctx,
  body: CreateAppointmentRequestBody,
) {
  assertCanRequestAppointment(ctx);
  const db = getDb();
  const position = await getPositionById(db, ctx, body.positionId);
  if (!position) throw notFound();
  const person = await getPersonInChurch(db, ctx, body.personId);
  if (!person) throw notFound();
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }
  const id = await repo.insertAppointmentRequest(db, ctx, body);
  await writeAudit(db, ctx, {
    action: 'governance.appointment_request.created',
    entityType: 'appointment_request',
    entityId: id,
  });
  const row = await repo.getAppointmentRequest(db, ctx, id);
  if (!row) throw notFound();
  return toAppointmentRequestResponse(row);
}

export async function listAppointmentRequests(ctx: Ctx) {
  assertCanRequestAppointment(ctx);
  const rows = await repo.listAppointmentRequests(getDb(), ctx, 'pending');
  return { data: rows.map(toAppointmentRequestResponse) };
}

export async function decideAppointmentRequest(
  ctx: Ctx,
  id: string,
  body: DecideAppointmentRequestBody,
) {
  assertCanDecideAppointment(ctx);
  const db = getDb();
  const existing = await repo.getAppointmentRequest(db, ctx, id);
  if (!existing) throw notFound();
  if (existing.status !== 'pending') {
    throw conflict('Appointment request already decided.');
  }
  if (existing.requestedByUserId === ctx.actor.userAccountId) {
    throw forbidden('You cannot decide on a request you submitted.');
  }

  let resultingAppointmentId: string | undefined;
  if (body.action === 'approve') {
    const position = await getPositionById(db, ctx, existing.positionId);
    if (!position) throw notFound();
    if (position.occupancyPolicy === 'single') {
      const active = await countActiveAppointmentsForPosition(
        db,
        ctx,
        existing.positionId,
      );
      if (active > 0) {
        throw conflict(
          'This position allows only one active occupant. End the current appointment first.',
        );
      }
    }
    const effectiveFrom =
      body.effectiveFrom ?? new Date().toISOString().slice(0, 10);
    resultingAppointmentId = await insertAppointment(db, ctx, {
      positionId: existing.positionId,
      personId: existing.personId,
      organisationalUnitId: existing.organisationalUnitId ?? undefined,
      appointmentKind: body.appointmentKind ?? 'substantive',
      effectiveFrom,
      effectiveTo: body.effectiveTo,
    });
    await writeAudit(db, ctx, {
      action: 'organisation.appointment.created',
      entityType: 'appointment',
      entityId: resultingAppointmentId,
      metadata: {
        positionId: existing.positionId,
        personId: existing.personId,
        grantsPermissions: false,
        via: 'appointment_request',
      },
    });
  }

  await repo.decideAppointmentRequestRow(
    db,
    ctx,
    id,
    body.action === 'approve' ? 'approved' : 'rejected',
    body.note,
    resultingAppointmentId,
  );
  await writeAudit(db, ctx, {
    action: `governance.appointment_request.${body.action}`,
    entityType: 'appointment_request',
    entityId: id,
    metadata: { resultingAppointmentId: resultingAppointmentId ?? null },
  });
  const row = await repo.getAppointmentRequest(db, ctx, id);
  if (!row) throw notFound();
  return toAppointmentRequestResponse(row);
}

export async function createMeetingMinutes(
  ctx: Ctx,
  body: CreateMeetingMinutesBody,
) {
  assertCanWriteMinutes(ctx);
  const db = getDb();
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }
  const id = await repo.insertMeetingMinutes(db, ctx, body);
  await writeAudit(db, ctx, {
    action: 'governance.meeting_minutes.created',
    entityType: 'meeting_minutes',
    entityId: id,
  });
  const row = await repo.getMeetingMinutes(db, ctx, id);
  if (!row) throw notFound();
  return toMeetingMinutesResponse(row);
}

export async function listMeetingMinutes(ctx: Ctx) {
  assertCanReadMinutes(ctx);
  const rows = await repo.listMeetingMinutes(getDb(), ctx);
  return { data: rows.map(toMeetingMinutesResponse) };
}

export async function createSavedReport(ctx: Ctx, body: CreateSavedReportBody) {
  assertCanReadLeadershipReports(ctx);
  const db = getDb();
  try {
    const id = await repo.insertSavedReport(db, ctx, body);
    await writeAudit(db, ctx, {
      action: 'governance.saved_report.created',
      entityType: 'saved_report',
      entityId: id,
    });
    const row = await repo.getSavedReport(db, ctx, id);
    if (!row) throw notFound();
    return toSavedReportResponse(row);
  } catch (e) {
    if (
      typeof e === 'object' &&
      e &&
      'code' in e &&
      (e as { code?: string }).code === '23505'
    ) {
      throw conflict('A saved report with this name already exists.');
    }
    throw e;
  }
}

export async function listSavedReports(ctx: Ctx) {
  assertCanReadLeadershipReports(ctx);
  const rows = await repo.listSavedReports(getDb(), ctx);
  return { data: rows.map(toSavedReportResponse) };
}

/** Run a saved custom report view (catalogue report + stored filters). */
export async function runSavedReport(ctx: Ctx, id: string) {
  assertCanReadLeadershipReports(ctx);
  const row = await repo.getSavedReport(getDb(), ctx, id);
  if (!row) throw notFound();
  const filters = (row.filters ?? {}) as ReportQuery;
  const result = await getLeadershipReport(ctx, row.reportId, filters);
  return { savedReport: toSavedReportResponse(row), result };
}
