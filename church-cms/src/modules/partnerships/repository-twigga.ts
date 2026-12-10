import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type {
  CreatePartnershipBody,
  ListContributionsQuery,
  ListPartnershipsQuery,
  RecordContributionBody,
} from './schemas';
import type { DueScheduleItem } from './schedule';

const PARTNERSHIPS = 'ministry_partnerships';
const DUES = 'partnership_due_items';
const CONTRIBUTIONS = 'partnership_contributions';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNumber(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function asDate(v: unknown): Date | null {
  return typeof v === 'string' && v ? new Date(v) : null;
}

function partnershipsPath(churchId: string) {
  return churchCollection(churchId, PARTNERSHIPS);
}
function duesPath(churchId: string) {
  return churchCollection(churchId, DUES);
}
function contributionsPath(churchId: string) {
  return churchCollection(churchId, CONTRIBUTIONS);
}

function partnershipRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    organisationalUnitId: String(fields.organisationalUnitId),
    fundId: asString(fields.fundId),
    amountMinor: asNumber(fields.amountMinor),
    currency: String(fields.currency ?? 'TZS'),
    frequency: String(fields.frequency),
    customIntervalDays:
      typeof fields.customIntervalDays === 'number'
        ? fields.customIntervalDays
        : null,
    startsOn: String(fields.startsOn),
    endsOn: asString(fields.endsOn),
    paymentPreference: asString(fields.paymentPreference),
    memberNote: asString(fields.memberNote),
    financeNote: asString(fields.financeNote),
    status: String(fields.status ?? 'pending'),
    approvedAt: asDate(fields.approvedAt),
    approvedBy: asString(fields.approvedBy),
    rejectedAt: asDate(fields.rejectedAt),
    rejectedBy: asString(fields.rejectedBy),
    rejectionReason: asString(fields.rejectionReason),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

function dueRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    partnershipId: String(fields.partnershipId),
    dueOn: String(fields.dueOn),
    amountMinor: asNumber(fields.amountMinor),
    currency: String(fields.currency ?? 'TZS'),
    status: String(fields.status ?? 'open'),
    periodKey: String(fields.periodKey),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

function contributionRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    partnershipId: String(fields.partnershipId),
    dueItemId: asString(fields.dueItemId),
    amountMinor: asNumber(fields.amountMinor),
    currency: String(fields.currency ?? 'TZS'),
    paidOn: String(fields.paidOn),
    paymentMethod: asString(fields.paymentMethod),
    reference: asString(fields.reference),
    note: asString(fields.note),
    source: String(fields.source ?? 'member'),
    status: String(fields.status ?? 'pending'),
    recordedBy: asString(fields.recordedBy),
    verifiedAt: asDate(fields.verifiedAt),
    verifiedBy: asString(fields.verifiedBy),
    rejectedAt: asDate(fields.rejectedAt),
    rejectedBy: asString(fields.rejectedBy),
    rejectionReason: asString(fields.rejectionReason),
    journalId: asString(fields.journalId),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

async function loadPartnership(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(partnershipsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return fields;
}

export async function insertPartnershipTwigga(
  ctx: Ctx,
  personId: string,
  body: CreatePartnershipBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(partnershipsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId,
    organisationalUnitId: body.organisationalUnitId,
    fundId: body.fundId ?? null,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    frequency: body.frequency,
    customIntervalDays: body.customIntervalDays ?? null,
    startsOn: body.startsOn,
    endsOn: body.endsOn ?? null,
    paymentPreference: body.paymentPreference ?? null,
    memberNote: body.memberNote ?? null,
    financeNote: null,
    status: 'pending',
    approvedAt: null,
    approvedBy: null,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getPartnershipTwigga(ctx: Ctx, id: string) {
  const fields = await loadPartnership(ctx, id);
  return fields ? partnershipRow(fields) : null;
}

export async function listPartnershipsTwigga(
  ctx: Ctx,
  query: ListPartnershipsQuery,
  personId?: string,
) {
  let rows = (
    await twiggaQueryDocuments(partnershipsPath(ctx.churchId), { limit: 500 })
  ).filter((r) => !r.fields.deletedAt && String(r.fields.churchId) === ctx.churchId);
  if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  if (query.organisationalUnitId) {
    rows = rows.filter(
      (r) => String(r.fields.organisationalUnitId) === query.organisationalUnitId,
    );
  }
  if (personId) {
    rows = rows.filter((r) => String(r.fields.personId) === personId);
  }
  rows.sort((a, b) =>
    String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
  );
  return rows.slice(0, query.limit).map((r) => partnershipRow(r.fields));
}

export async function markPartnershipApprovedTwigga(
  ctx: Ctx,
  id: string,
  fundId?: string,
  financeNote?: string,
) {
  const current = await loadPartnership(ctx, id);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(partnershipsPath(ctx.churchId), id, {
    ...current,
    status: 'active',
    approvedAt: now,
    approvedBy: ctx.actor.userAccountId,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    ...(fundId ? { fundId } : {}),
    ...(financeNote ? { financeNote } : {}),
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
}

export async function markPartnershipRejectedTwigga(
  ctx: Ctx,
  id: string,
  reason?: string,
) {
  const current = await loadPartnership(ctx, id);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(partnershipsPath(ctx.churchId), id, {
    ...current,
    status: 'rejected',
    rejectedAt: now,
    rejectedBy: ctx.actor.userAccountId,
    rejectionReason: reason ?? null,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
}

export async function insertContributionTwigga(
  ctx: Ctx,
  partnershipId: string,
  body: RecordContributionBody,
  source: 'member' | 'finance',
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(contributionsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    partnershipId,
    dueItemId: body.dueItemId ?? null,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    paidOn: body.paidOn,
    paymentMethod: body.paymentMethod ?? null,
    reference: body.reference ?? null,
    note: body.note ?? null,
    source,
    status: 'pending',
    recordedBy: ctx.actor.userAccountId,
    verifiedAt: null,
    verifiedBy: null,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    journalId: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getContributionTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(contributionsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return contributionRow(fields);
}

export async function listContributionsForPartnershipTwigga(
  ctx: Ctx,
  partnershipId: string,
  query: ListContributionsQuery,
) {
  let rows = (
    await twiggaQueryDocuments(contributionsPath(ctx.churchId), { limit: 500 })
  ).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      String(r.fields.partnershipId) === partnershipId,
  );
  if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  rows.sort((a, b) => String(b.fields.paidOn).localeCompare(String(a.fields.paidOn)));
  return rows.slice(0, query.limit).map((r) => contributionRow(r.fields));
}

export async function markContributionVerifiedTwigga(
  ctx: Ctx,
  id: string,
  journalId?: string,
) {
  const current = await twiggaGetDocument(contributionsPath(ctx.churchId), id);
  if (!current || current.deletedAt) return;
  assertTenantDoc(ctx, current);
  const now = new Date().toISOString();
  await twiggaSetDocument(contributionsPath(ctx.churchId), id, {
    ...current,
    status: 'verified',
    verifiedAt: now,
    verifiedBy: ctx.actor.userAccountId,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    ...(journalId ? { journalId } : {}),
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
}

export async function linkContributionDueItemTwigga(
  ctx: Ctx,
  contributionId: string,
  dueItemId: string,
) {
  const current = await twiggaGetDocument(
    contributionsPath(ctx.churchId),
    contributionId,
  );
  if (!current || current.deletedAt) return;
  assertTenantDoc(ctx, current);
  await twiggaSetDocument(contributionsPath(ctx.churchId), contributionId, {
    ...current,
    dueItemId,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function getDueItemTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(duesPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return dueRow(fields);
}

export async function sumVerifiedAgainstDueItemTwigga(dueItemId: string) {
  const { listChurchIds } = await import('@/platform/twigga/platform-docs');
  let total = 0;
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(contributionsPath(churchId), {
      limit: 500,
    });
    total += rows
      .filter(
        (r) =>
          !r.fields.deletedAt &&
          String(r.fields.churchId) === churchId &&
          String(r.fields.dueItemId) === dueItemId &&
          String(r.fields.status) === 'verified',
      )
      .reduce((sum, r) => sum + asNumber(r.fields.amountMinor), 0);
  }
  return total;
}

export async function setDueItemStatusTwigga(
  ctx: Ctx,
  id: string,
  status: 'open' | 'partial' | 'paid' | 'waived' | 'cancelled',
) {
  const current = await twiggaGetDocument(duesPath(ctx.churchId), id);
  if (!current || current.deletedAt) return;
  assertTenantDoc(ctx, current);
  await twiggaSetDocument(duesPath(ctx.churchId), id, {
    ...current,
    status,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function findAllocatableDueItemTwigga(
  ctx: Ctx,
  partnershipId: string,
  paidOn: string,
) {
  const rows = (
    await twiggaQueryDocuments(duesPath(ctx.churchId), { limit: 500 })
  )
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.churchId) === ctx.churchId &&
        String(r.fields.partnershipId) === partnershipId &&
        (String(r.fields.status) === 'open' ||
          String(r.fields.status) === 'partial'),
    )
    .sort((a, b) => String(a.fields.dueOn).localeCompare(String(b.fields.dueOn)))
    .slice(0, 50)
    .map((r) => dueRow(r.fields));
  const onOrBefore = rows.find((r) => r.dueOn <= paidOn);
  return onOrBefore ?? rows[0] ?? null;
}

export async function markContributionRejectedTwigga(
  ctx: Ctx,
  id: string,
  reason?: string,
) {
  const current = await twiggaGetDocument(contributionsPath(ctx.churchId), id);
  if (!current || current.deletedAt) return;
  assertTenantDoc(ctx, current);
  const now = new Date().toISOString();
  await twiggaSetDocument(contributionsPath(ctx.churchId), id, {
    ...current,
    status: 'rejected',
    rejectedAt: now,
    rejectedBy: ctx.actor.userAccountId,
    rejectionReason: reason ?? null,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
}

export async function findDuplicateContributionTwigga(
  ctx: Ctx,
  partnershipId: string,
  reference: string,
) {
  const rows = await twiggaQueryDocuments(contributionsPath(ctx.churchId), {
    limit: 500,
  });
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      String(r.fields.partnershipId) === partnershipId &&
      String(r.fields.reference) === reference &&
      String(r.fields.status) !== 'rejected',
  );
  return match ? contributionRow(match.fields) : null;
}

export async function listPendingContributionsTwigga(ctx: Ctx, limit: number) {
  const rows = (
    await twiggaQueryDocuments(contributionsPath(ctx.churchId), { limit: 500 })
  )
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.churchId) === ctx.churchId &&
        String(r.fields.status) === 'pending',
    )
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, limit).map((r) => contributionRow(r.fields));
}

export async function ministryPartnershipStatsTwigga(
  ctx: Ctx,
  organisationalUnitId: string,
) {
  const partnerships = (
    await twiggaQueryDocuments(partnershipsPath(ctx.churchId), { limit: 500 })
  ).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      String(r.fields.organisationalUnitId) === organisationalUnitId,
  );
  const active = partnerships.filter((r) => String(r.fields.status) === 'active');
  const partnerIds = new Set(active.map((r) => String(r.fields.personId)));
  const expectedMinor = active.reduce(
    (sum, r) => sum + asNumber(r.fields.amountMinor),
    0,
  );
  const currency = String(active[0]?.fields.currency ?? 'TZS');
  const unitPartnershipIds = new Set(
    partnerships.map((r) => String(r.fields.id ?? r.id)),
  );
  const receivedMinor = (
    await twiggaQueryDocuments(contributionsPath(ctx.churchId), { limit: 500 })
  )
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.churchId) === ctx.churchId &&
        String(r.fields.status) === 'verified' &&
        unitPartnershipIds.has(String(r.fields.partnershipId)),
    )
    .reduce((sum, r) => sum + asNumber(r.fields.amountMinor), 0);
  return {
    partnerCount: partnerIds.size,
    expectedMinor,
    receivedMinor,
    currency,
  };
}

export async function insertDueItemsIdempotentTwigga(
  ctx: Ctx,
  partnershipId: string,
  items: DueScheduleItem[],
): Promise<number> {
  if (items.length === 0) return 0;
  const existing = (
    await twiggaQueryDocuments(duesPath(ctx.churchId), { limit: 500 })
  ).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      String(r.fields.partnershipId) === partnershipId,
  );
  const have = new Set(existing.map((r) => String(r.fields.periodKey)));
  const fresh = items.filter((i) => !have.has(i.periodKey));
  const now = new Date().toISOString();
  for (const item of fresh) {
    const id = newId();
    await twiggaSetDocument(duesPath(ctx.churchId), id, {
      id,
      churchId: ctx.churchId,
      partnershipId,
      dueOn: item.dueOn,
      amountMinor: item.amountMinor,
      currency: item.currency,
      status: 'open',
      periodKey: item.periodKey,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
  }
  return fresh.length;
}

export async function listDueItemsForPartnershipTwigga(
  ctx: Ctx,
  partnershipId: string,
  limit: number,
) {
  const rows = (
    await twiggaQueryDocuments(duesPath(ctx.churchId), { limit: 500 })
  )
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.churchId) === ctx.churchId &&
        String(r.fields.partnershipId) === partnershipId,
    )
    .sort((a, b) => String(a.fields.dueOn).localeCompare(String(b.fields.dueOn)));
  return rows.slice(0, limit).map((r) => dueRow(r.fields));
}

export async function cancelOpenFutureDueItemsTwigga(
  ctx: Ctx,
  partnershipId: string,
  fromDueOn: string,
) {
  const rows = await twiggaQueryDocuments(duesPath(ctx.churchId), { limit: 500 });
  const now = new Date().toISOString();
  for (const r of rows) {
    if (r.fields.deletedAt) continue;
    if (String(r.fields.churchId) !== ctx.churchId) continue;
    if (String(r.fields.partnershipId) !== partnershipId) continue;
    if (String(r.fields.status) !== 'open') continue;
    if (String(r.fields.dueOn) < fromDueOn) continue;
    const id = String(r.fields.id ?? r.id);
    await twiggaSetDocument(duesPath(ctx.churchId), id, {
      ...r.fields,
      status: 'cancelled',
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    });
  }
}

export async function setPartnershipStatusTwigga(
  ctx: Ctx,
  id: string,
  status: 'active' | 'paused' | 'ended',
) {
  const current = await loadPartnership(ctx, id);
  if (!current) return;
  await twiggaSetDocument(partnershipsPath(ctx.churchId), id, {
    ...current,
    status,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}
