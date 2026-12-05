import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
import { can } from '@/modules/access-control/can';
import { getChurchSettings } from '@/modules/churches/repository';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { getUnitById } from '@/modules/organisation/repository';
import { findPersonIdForUser, getPersonInChurch } from '@/modules/people/repository';
import {
  DEFAULT_AGGREGATE_MIN_PARTNERS,
  type PartnershipFrequency,
} from './constants';
import {
  toContributionConfidential,
  toDueItemResponse,
  toPartnershipConfidential,
} from './mappers';
import {
  assertCanApprovePartnerships,
  assertCanConfidentialRead,
  assertCanReadAggregates,
  assertCanRecordPartnershipPayment,
  assertCanVerifyPartnershipPayment,
  canConfidentialRead,
} from './policies';
import {
  buildDueSchedule,
  defaultHorizonEnd,
} from './schedule';
import type {
  CreatePartnershipBody,
  DecideContributionBody,
  DecidePartnershipBody,
  ListContributionsQuery,
  ListDueItemsQuery,
  ListPartnershipsQuery,
  MinistryAggregateQuery,
  RecordContributionBody,
  UpdatePartnershipStatusBody,
} from './schemas';
import {
  allocateContributionToDueItem,
  postContributionJournal,
  resolvePartnershipPostingAccounts,
} from './posting';
import * as repo from './repository';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

async function resolveActorPersonId(ctx: Ctx): Promise<string | null> {
  const db = getDb();
  return ctx.actor.personId ?? (await findPersonIdForUser(db, ctx)) ?? null;
}

async function aggregateMinPartners(ctx: Ctx): Promise<number> {
  const row = await getChurchSettings(getDb(), ctx);
  const raw = (row?.settings ?? {}) as Record<string, unknown>;
  const resolved = resolveChurchSettings(raw);
  return (
    resolved.thresholds.partnershipAggregateMinPartners ??
    DEFAULT_AGGREGATE_MIN_PARTNERS
  );
}

export async function createPartnership(ctx: Ctx, body: CreatePartnershipBody) {
  const db = getDb();
  const unit = await getUnitById(db, ctx, body.organisationalUnitId);
  if (!unit) throw notFound();

  let personId = body.personId;
  if (personId) {
    if (!canConfidentialRead(ctx) && !can(ctx, 'partnerships:write')) {
      throw forbidden();
    }
    const person = await getPersonInChurch(db, ctx, personId);
    if (!person) throw notFound();
  } else {
    personId = (await resolveActorPersonId(ctx)) ?? undefined;
    if (!personId) {
      throw validationFailed([
        {
          field: 'personId',
          code: 'required',
          message: 'No person linked to this account',
        },
      ]);
    }
  }

  const id = await repo.insertPartnership(db, ctx, personId, body);
  await writeAudit(db, ctx, {
    action: 'partnership.created',
    entityType: 'ministry_partnership',
    entityId: id,
    metadata: {
      organisationalUnitId: body.organisationalUnitId,
      frequency: body.frequency,
    },
  });
  const row = await repo.getPartnership(db, ctx, id);
  if (!row) throw notFound();
  return toPartnershipConfidential(row);
}

export async function listMyPartnerships(ctx: Ctx, query: ListPartnershipsQuery) {
  const personId = await resolveActorPersonId(ctx);
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account',
      },
    ]);
  }
  const rows = await repo.listPartnerships(getDb(), ctx, query, personId);
  return { data: rows.map(toPartnershipConfidential) };
}

export async function listConfidentialPartnerships(
  ctx: Ctx,
  query: ListPartnershipsQuery,
) {
  assertCanConfidentialRead(ctx);
  const rows = await repo.listPartnerships(getDb(), ctx, query);
  return { data: rows.map(toPartnershipConfidential) };
}

export async function decidePartnership(
  ctx: Ctx,
  partnershipId: string,
  body: DecidePartnershipBody,
) {
  assertCanApprovePartnerships(ctx);
  const db = getDb();
  const row = await repo.getPartnership(db, ctx, partnershipId);
  if (!row) throw notFound();
  if (row.status !== 'pending') {
    throw conflict('Only pending partnerships can be decided.');
  }
  if (body.action === 'approve') {
    await repo.markPartnershipApproved(
      db,
      ctx,
      partnershipId,
      body.fundId,
      body.note,
    );
  } else {
    await repo.markPartnershipRejected(db, ctx, partnershipId, body.note);
  }
  await writeAudit(db, ctx, {
    action: `partnership.${body.action}`,
    entityType: 'ministry_partnership',
    entityId: partnershipId,
    metadata: { note: body.note ?? null },
  });
  const updated = await repo.getPartnership(db, ctx, partnershipId);
  if (!updated) throw notFound();
  if (body.action === 'approve') {
    await generateDueItemsForPartnership(ctx, updated);
  }
  return toPartnershipConfidential(updated);
}

async function generateDueItemsForPartnership(
  ctx: Ctx,
  partnership: {
    id: string;
    status: string;
    frequency: string;
    customIntervalDays: number | null;
    startsOn: string;
    endsOn: string | null;
    amountMinor: number;
    currency: string;
  },
): Promise<{ created: number }> {
  if (partnership.status !== 'active') {
    return { created: 0 };
  }
  const schedule = buildDueSchedule({
    frequency: partnership.frequency as PartnershipFrequency,
    customIntervalDays: partnership.customIntervalDays,
    startsOn: partnership.startsOn,
    endsOn: partnership.endsOn,
    amountMinor: partnership.amountMinor,
    currency: partnership.currency,
    horizonEnd: defaultHorizonEnd(partnership.startsOn, todayYmd()),
  });
  const created = await repo.insertDueItemsIdempotent(
    getDb(),
    ctx,
    partnership.id,
    schedule,
  );
  if (created > 0) {
    await writeAudit(getDb(), ctx, {
      action: 'partnership.due_items.generated',
      entityType: 'ministry_partnership',
      entityId: partnership.id,
      metadata: { created, totalPlanned: schedule.length },
    });
  }
  return { created };
}

export async function generatePartnershipDueItems(
  ctx: Ctx,
  partnershipId: string,
) {
  const db = getDb();
  const partnership = await repo.getPartnership(db, ctx, partnershipId);
  if (!partnership) throw notFound();
  await assertCanAccessPartnership(ctx, partnership);
  if (
    !canConfidentialRead(ctx) &&
    !can(ctx, 'partnerships:approve') &&
    !can(ctx, 'partnerships:write')
  ) {
    // Self-access is enough to refresh schedule for own active partnership.
    const personId = await resolveActorPersonId(ctx);
    if (!personId || personId !== partnership.personId) throw forbidden();
  }
  if (partnership.status !== 'active') {
    throw conflict('Due items are only generated for active partnerships.');
  }
  return generateDueItemsForPartnership(ctx, partnership);
}

export async function listPartnershipDueItems(
  ctx: Ctx,
  partnershipId: string,
  query: ListDueItemsQuery,
) {
  const db = getDb();
  const partnership = await repo.getPartnership(db, ctx, partnershipId);
  if (!partnership) throw notFound();
  await assertCanAccessPartnership(ctx, partnership);
  const rows = await repo.listDueItemsForPartnership(
    db,
    ctx,
    partnershipId,
    query.limit,
  );
  return { data: rows.map(toDueItemResponse) };
}

export async function updatePartnershipStatus(
  ctx: Ctx,
  partnershipId: string,
  body: UpdatePartnershipStatusBody,
) {
  const db = getDb();
  const partnership = await repo.getPartnership(db, ctx, partnershipId);
  if (!partnership) throw notFound();
  await assertCanAccessPartnership(ctx, partnership);

  const from = partnership.status;
  const to = body.status;
  const allowed =
    (from === 'active' && (to === 'paused' || to === 'ended')) ||
    (from === 'paused' && (to === 'active' || to === 'ended')) ||
    (from === 'ended' && to === 'ended');
  if (!allowed) {
    throw conflict(`Cannot change partnership status from ${from} to ${to}.`);
  }

  await repo.setPartnershipStatus(db, ctx, partnershipId, to);
  if (to === 'paused' || to === 'ended') {
    await repo.cancelOpenFutureDueItems(db, ctx, partnershipId, todayYmd());
  }
  if (to === 'active' && from === 'paused') {
    const updated = await repo.getPartnership(db, ctx, partnershipId);
    if (updated) await generateDueItemsForPartnership(ctx, updated);
  }

  await writeAudit(db, ctx, {
    action: 'partnership.status_changed',
    entityType: 'ministry_partnership',
    entityId: partnershipId,
    metadata: { from, to },
  });
  const row = await repo.getPartnership(db, ctx, partnershipId);
  if (!row) throw notFound();
  return toPartnershipConfidential(row);
}

async function assertCanAccessPartnership(
  ctx: Ctx,
  partnership: { personId: string },
): Promise<'self' | 'confidential'> {
  if (canConfidentialRead(ctx)) return 'confidential';
  const personId = await resolveActorPersonId(ctx);
  if (personId && personId === partnership.personId) return 'self';
  throw forbidden();
}

export async function recordContribution(
  ctx: Ctx,
  partnershipId: string,
  body: RecordContributionBody,
) {
  const db = getDb();
  const partnership = await repo.getPartnership(db, ctx, partnershipId);
  if (!partnership) throw notFound();
  if (partnership.status !== 'active') {
    throw conflict('Contributions can only be recorded for active partnerships.');
  }

  const access = await assertCanAccessPartnership(ctx, partnership);
  let source: 'member' | 'finance' = 'member';
  if (access === 'confidential') {
    if (can(ctx, 'partnerships:payment_record')) {
      source = 'finance';
      assertCanRecordPartnershipPayment(ctx);
    } else {
      // Confidential reader who is also the partner
      const personId = await resolveActorPersonId(ctx);
      if (!personId || personId !== partnership.personId) {
        assertCanRecordPartnershipPayment(ctx);
      }
    }
  }

  if (body.reference) {
    const dup = await repo.findDuplicateContribution(
      db,
      ctx,
      partnershipId,
      body.reference,
    );
    if (dup) {
      throw conflict('A contribution with this reference already exists.');
    }
  }

  const id = await repo.insertContribution(db, ctx, partnershipId, body, source);
  await writeAudit(db, ctx, {
    action: 'partnership.contribution.recorded',
    entityType: 'partnership_contribution',
    entityId: id,
    metadata: { partnershipId, source, amountMinor: body.amountMinor },
  });
  const row = await repo.getContribution(db, ctx, id);
  if (!row) throw notFound();
  return toContributionConfidential(row);
}

export async function listPartnershipContributions(
  ctx: Ctx,
  partnershipId: string,
  query: ListContributionsQuery,
) {
  const db = getDb();
  const partnership = await repo.getPartnership(db, ctx, partnershipId);
  if (!partnership) throw notFound();
  await assertCanAccessPartnership(ctx, partnership);
  const rows = await repo.listContributionsForPartnership(
    db,
    ctx,
    partnershipId,
    query,
  );
  return { data: rows.map(toContributionConfidential) };
}

export async function listPendingContributions(ctx: Ctx, limit = 50) {
  assertCanVerifyPartnershipPayment(ctx);
  const rows = await repo.listPendingContributions(getDb(), ctx, limit);
  return { data: rows.map(toContributionConfidential) };
}

export async function decideContribution(
  ctx: Ctx,
  contributionId: string,
  body: DecideContributionBody,
) {
  assertCanVerifyPartnershipPayment(ctx);
  const db = getDb();
  const row = await repo.getContribution(db, ctx, contributionId);
  if (!row) throw notFound();
  if (row.status !== 'pending') {
    throw conflict('Only pending contributions can be decided.');
  }
  if (row.recordedBy && row.recordedBy === ctx.actor.userAccountId) {
    throw forbidden('You cannot verify a contribution you recorded.');
  }
  if (body.action === 'verify') {
    const partnership = await repo.getPartnership(db, ctx, row.partnershipId);
    if (!partnership) throw notFound();

    const accounts = await resolvePartnershipPostingAccounts(db, ctx, row, {
      incomeAccountId: body.incomeAccountId,
      depositAccountId: body.depositAccountId,
    });
    const journalId = await postContributionJournal(
      db,
      ctx,
      row,
      partnership,
      accounts,
    );
    await repo.markContributionVerified(db, ctx, contributionId, journalId);
    const afterVerify = await repo.getContribution(db, ctx, contributionId);
    if (!afterVerify) throw notFound();
    await allocateContributionToDueItem(db, ctx, afterVerify, {
      dueItemId: body.dueItemId,
    });
  } else {
    await repo.markContributionRejected(db, ctx, contributionId, body.reason!);
  }
  await writeAudit(db, ctx, {
    action: `partnership.contribution.${body.action}`,
    entityType: 'partnership_contribution',
    entityId: contributionId,
    metadata: {
      reason: body.reason ?? null,
      incomeAccountId: body.incomeAccountId ?? null,
      depositAccountId: body.depositAccountId ?? null,
      dueItemId: body.dueItemId ?? null,
    },
  });
  const updated = await repo.getContribution(db, ctx, contributionId);
  if (!updated) throw notFound();
  return toContributionConfidential(updated);
}

/**
 * Ministry-safe aggregate. Exact totals only when distinct active partners ≥ threshold.
 * Never returns identities or individual amounts.
 */
export async function getMinistryPartnershipAggregate(
  ctx: Ctx,
  query: MinistryAggregateQuery,
) {
  assertCanReadAggregates(ctx);
  const db = getDb();
  const unit = await getUnitById(db, ctx, query.organisationalUnitId);
  if (!unit) throw notFound();

  const stats = await repo.ministryPartnershipStats(
    db,
    ctx,
    query.organisationalUnitId,
  );
  const minPartners = await aggregateMinPartners(ctx);
  const unlocked = stats.partnerCount >= minPartners;

  return {
    organisationalUnitId: query.organisationalUnitId,
    currency: stats.currency,
    partnerCount: unlocked || canConfidentialRead(ctx) ? stats.partnerCount : null,
    threshold: minPartners,
    unlocked,
    expectedMinor: unlocked || canConfidentialRead(ctx) ? stats.expectedMinor : null,
    receivedMinor: unlocked || canConfidentialRead(ctx) ? stats.receivedMinor : null,
    outstandingMinor:
      unlocked || canConfidentialRead(ctx)
        ? Math.max(0, stats.expectedMinor - stats.receivedMinor)
        : null,
    message: unlocked
      ? null
      : `Aggregates unlock when at least ${minPartners} partners support this ministry.`,
  };
}
