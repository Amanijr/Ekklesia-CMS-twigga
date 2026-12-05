import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { getChurchById } from '@/modules/churches/repository';
import {
  ensureMembershipMemberCode,
  getMembershipForPerson,
} from '@/modules/membership/repository';
import { getPersonInChurch, findPersonIdForUser } from '@/modules/people/repository';
import type { FinancialQueryStatus } from './constants';
import {
  toFinanceFinancialQueryResponse,
  toFinancialQueryResponse,
  toGivingStatementDetail,
  toGivingStatementSummary,
  toPrivateOfferingNoteResponse,
} from './mappers';
import { notifyFinancialQueryDecided } from './notify';
import {
  assertCanResolveFinancialQueries,
  assertMemberPerson,
} from './policies';
import { canTransitionFinancialQuery } from './query-transitions';
import * as queriesRepo from './queries-repository';
import * as repo from './repository';
import {
  buildStatementLines,
  totalsByCurrency,
  validateStatementPeriod,
} from './statement-calc';
import { buildStatementPdf } from './statement-pdf';
import type { StatementSnapshot } from './statement-types';
import * as statementsRepo from './statements-repository';
import type {
  CreateFinancialQueryBody,
  CreateGivingStatementBody,
  CreatePrivateOfferingNoteBody,
  DecideFinancialQueryBody,
  ListFinanceFinancialQueriesQuery,
  ListGivingStatementsQuery,
  ListMyFinancialQueriesQuery,
  ListPrivateOfferingNotesQuery,
  StatementPeriodQuery,
  UpdatePrivateOfferingNoteBody,
} from './schemas';

async function resolveMemberPersonId(ctx: Ctx): Promise<string> {
  if (ctx.actor.personId) return ctx.actor.personId;
  const linked = await findPersonIdForUser(getDb(), ctx);
  if (!linked) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account',
      },
    ]);
  }
  return linked;
}

/**
 * Private Sunday self-records — never write offerings or journals.
 * Visible only to the authenticated member (person match).
 */
export async function listMyPrivateOfferingNotes(
  ctx: Ctx,
  query: ListPrivateOfferingNotesQuery,
) {
  const personId = assertMemberPerson(ctx);
  const rows = await repo.listPrivateNotesForPerson(
    getDb(),
    ctx,
    personId,
    query.limit,
  );
  return { data: rows.map(toPrivateOfferingNoteResponse) };
}

export async function createMyPrivateOfferingNote(
  ctx: Ctx,
  body: CreatePrivateOfferingNoteBody,
) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const id = await repo.insertPrivateNote(db, ctx, personId, body);
  await writeAudit(db, ctx, {
    action: 'giving.private_note.created',
    entityType: 'member_private_offering_note',
    entityId: id,
    metadata: {
      serviceDate: body.serviceDate,
      amountMinor: body.amountMinor,
      currency: body.currency ?? 'TZS',
    },
  });
  const row = await repo.getPrivateNoteForPerson(db, ctx, personId, id);
  if (!row) throw notFound();
  return toPrivateOfferingNoteResponse(row);
}

export async function updateMyPrivateOfferingNote(
  ctx: Ctx,
  id: string,
  body: UpdatePrivateOfferingNoteBody,
) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const existing = await repo.getPrivateNoteForPerson(db, ctx, personId, id);
  if (!existing) throw notFound();
  await repo.updatePrivateNote(db, ctx, personId, id, body);
  await writeAudit(db, ctx, {
    action: 'giving.private_note.updated',
    entityType: 'member_private_offering_note',
    entityId: id,
    metadata: { fields: Object.keys(body) },
  });
  const row = await repo.getPrivateNoteForPerson(db, ctx, personId, id);
  if (!row) throw notFound();
  return toPrivateOfferingNoteResponse(row);
}

export async function deleteMyPrivateOfferingNote(ctx: Ctx, id: string) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const existing = await repo.getPrivateNoteForPerson(db, ctx, personId, id);
  if (!existing) throw notFound();
  await repo.softDeletePrivateNote(db, ctx, personId, id);
  await writeAudit(db, ctx, {
    action: 'giving.private_note.deleted',
    entityType: 'member_private_offering_note',
    entityId: id,
    metadata: {},
  });
  return { ok: true as const };
}

export async function listMyFinancialQueries(
  ctx: Ctx,
  query: ListMyFinancialQueriesQuery,
) {
  const personId = assertMemberPerson(ctx);
  const rows = await queriesRepo.listQueriesForPerson(
    getDb(),
    ctx,
    personId,
    query.limit,
  );
  return { data: rows.map(toFinancialQueryResponse) };
}

/**
 * Member correction / discrepancy case. Does not mutate official finance rows.
 * Finance resolution queue is Phase 8.
 */
export async function createMyFinancialQuery(
  ctx: Ctx,
  body: CreateFinancialQueryBody,
) {
  const personId = assertMemberPerson(ctx);
  const db = getDb();
  const id = await queriesRepo.insertFinancialQuery(db, ctx, personId, body);
  await writeAudit(db, ctx, {
    action: 'giving.financial_query.created',
    entityType: 'member_financial_query',
    entityId: id,
    metadata: {
      category: body.category,
      subjectType: body.subjectType ?? null,
      subjectId: body.subjectId ?? null,
    },
  });
  const row = await queriesRepo.getQueryForPerson(db, ctx, personId, id);
  if (!row) throw notFound();
  return toFinancialQueryResponse(row);
}

function targetStatusForAction(
  action: DecideFinancialQueryBody['action'],
): FinancialQueryStatus {
  switch (action) {
    case 'review':
      return 'in_review';
    case 'resolve':
      return 'resolved';
    case 'reject':
      return 'rejected';
    case 'close':
      return 'closed';
    case 'reopen':
      return 'open';
  }
}

/** Finance queue — open cases from members; never mutates official gift rows. */
export async function listFinanceFinancialQueries(
  ctx: Ctx,
  query: ListFinanceFinancialQueriesQuery,
) {
  assertCanResolveFinancialQueries(ctx);
  const rows = await queriesRepo.listQueriesForChurch(getDb(), ctx, {
    status: query.status,
    limit: query.limit,
  });
  return {
    data: rows.map((r) =>
      toFinanceFinancialQueryResponse(r.query, r.personDisplayName),
    ),
  };
}

export async function decideFinancialQuery(
  ctx: Ctx,
  queryId: string,
  body: DecideFinancialQueryBody,
) {
  assertCanResolveFinancialQueries(ctx);
  const db = getDb();
  const row = await queriesRepo.getQueryInChurch(db, ctx, queryId);
  if (!row) throw notFound();

  const next = targetStatusForAction(body.action);
  const current = row.status as FinancialQueryStatus;
  if (!canTransitionFinancialQuery(current, next)) {
    throw conflict(`Cannot move query from ${current} to ${next}.`);
  }

  await queriesRepo.updateFinancialQueryStatus(db, ctx, queryId, {
    status: next,
    resolutionNote: body.resolutionNote,
    clearResolution: body.action === 'reopen',
  });

  await writeAudit(db, ctx, {
    action: `giving.financial_query.${body.action}`,
    entityType: 'member_financial_query',
    entityId: queryId,
    metadata: {
      from: current,
      to: next,
      personId: row.personId,
    },
  });

  if (next === 'resolved' || next === 'rejected') {
    void notifyFinancialQueryDecided({
      ctx,
      personId: row.personId,
      queryId,
      outcome: next,
    });
  }

  const updated = await queriesRepo.getQueryInChurch(db, ctx, queryId);
  if (!updated) throw notFound();
  const person = await getPersonInChurch(db, ctx, updated.personId);
  return toFinanceFinancialQueryResponse(
    updated,
    person?.displayName ?? 'Member',
  );
}

async function assembleStatementSnapshot(
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
): Promise<StatementSnapshot> {
  const period = validateStatementPeriod(periodFrom, periodTo);
  if (!period.ok) {
    throw validationFailed([
      {
        field: 'from',
        code: period.code,
        message: period.message,
      },
    ]);
  }

  const db = getDb();
  const [offerings, contributions, projectGifts, person, church] =
    await Promise.all([
      statementsRepo.listAttributedOfferingsInPeriod(
        db,
        ctx,
        personId,
        periodFrom,
        periodTo,
      ),
      statementsRepo.listVerifiedPartnershipContributionsInPeriod(
        db,
        ctx,
        personId,
        periodFrom,
        periodTo,
      ),
      statementsRepo.listPostedProjectContributionsInPeriod(
        db,
        ctx,
        personId,
        periodFrom,
        periodTo,
      ),
      getPersonInChurch(db, ctx, personId),
      getChurchById(db, ctx.churchId),
    ]);
  if (!person) throw notFound();
  if (!church) throw notFound();

  const membership = await getMembershipForPerson(db, ctx, personId);
  const memberCode = membership
    ? await ensureMembershipMemberCode(db, ctx, membership.id)
    : null;

  const lines = buildStatementLines({
    periodFrom,
    periodTo,
    offerings: offerings.map((o) => ({
      id: o.id,
      serviceDate: o.serviceDate,
      amountMinor: o.amountMinor,
      currency: o.currency,
      categoryCode: o.categoryCode,
      categoryName: o.categoryName,
    })),
    partnershipContributions: contributions.map((c) => ({
      id: c.id,
      paidOn: c.paidOn,
      amountMinor: c.amountMinor,
      currency: c.currency,
    })),
    projectContributions: projectGifts.map((c) => ({
      id: c.id,
      contributedOn: c.contributedOn,
      amountMinor: c.amountMinor,
      currency: c.currency,
      projectName: c.projectName,
      projectCode: c.projectCode,
    })),
  });

  return {
    periodFrom,
    periodTo,
    memberDisplayName: person.displayName,
    memberCode,
    churchName: church.name,
    lines,
    totals: totalsByCurrency(lines),
    generatedAt: new Date().toISOString(),
  };
}

/** Preview official gifts in a period — does not persist. */
export async function previewMyGivingStatement(
  ctx: Ctx,
  query: StatementPeriodQuery,
) {
  const personId = await resolveMemberPersonId(ctx);
  const snapshot = await assembleStatementSnapshot(
    ctx,
    personId,
    query.from,
    query.to,
  );
  return {
    periodFrom: snapshot.periodFrom,
    periodTo: snapshot.periodTo,
    memberDisplayName: snapshot.memberDisplayName,
    memberCode: snapshot.memberCode,
    churchName: snapshot.churchName,
    lineCount: snapshot.lines.length,
    lines: snapshot.lines,
    totals: snapshot.totals,
  };
}

/** Persist snapshot history and return summary (PDF via download route). */
export async function createMyGivingStatement(
  ctx: Ctx,
  body: CreateGivingStatementBody,
) {
  const personId = await resolveMemberPersonId(ctx);
  const db = getDb();
  const snapshot = await assembleStatementSnapshot(
    ctx,
    personId,
    body.from,
    body.to,
  );
  const id = await statementsRepo.insertGivingStatement(
    db,
    ctx,
    personId,
    snapshot,
  );
  await writeAudit(db, ctx, {
    action: 'giving.statement.created',
    entityType: 'member_giving_statement',
    entityId: id,
    metadata: {
      periodFrom: body.from,
      periodTo: body.to,
      lineCount: snapshot.lines.length,
    },
  });
  const row = await statementsRepo.getGivingStatementForPerson(
    db,
    ctx,
    personId,
    id,
  );
  if (!row) throw notFound();
  return toGivingStatementDetail(row);
}

export async function listMyGivingStatements(
  ctx: Ctx,
  query: ListGivingStatementsQuery,
) {
  const personId = await resolveMemberPersonId(ctx);
  const rows = await statementsRepo.listGivingStatementsForPerson(
    getDb(),
    ctx,
    personId,
    query.limit,
  );
  return { data: rows.map(toGivingStatementSummary) };
}

export async function getMyGivingStatement(ctx: Ctx, id: string) {
  const personId = await resolveMemberPersonId(ctx);
  const row = await statementsRepo.getGivingStatementForPerson(
    getDb(),
    ctx,
    personId,
    id,
  );
  if (!row) throw notFound();
  return toGivingStatementDetail(row);
}

/** PDF bytes for a previously generated statement (self-only). */
export async function getMyGivingStatementPdf(ctx: Ctx, id: string) {
  const personId = await resolveMemberPersonId(ctx);
  const row = await statementsRepo.getGivingStatementForPerson(
    getDb(),
    ctx,
    personId,
    id,
  );
  if (!row) throw notFound();
  const snapshot = row.snapshot as StatementSnapshot;
  const bytes = await buildStatementPdf(snapshot);
  return {
    bytes,
    filename: `giving-statement-${row.periodFrom}_${row.periodTo}.pdf`,
  };
}
