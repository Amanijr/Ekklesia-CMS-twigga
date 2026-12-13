import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type { FinancialQueryStatus } from './constants';
import type {
  CreateFinancialQueryBody,
  CreatePrivateOfferingNoteBody,
  UpdatePrivateOfferingNoteBody,
} from './schemas';
import type { StatementSnapshot } from './statement-types';

const NOTES = 'member_private_offering_notes';
const QUERIES = 'member_financial_queries';
const STATEMENTS = 'member_giving_statements';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asNumber(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function asDate(v: unknown): Date | null {
  return typeof v === 'string' && v ? new Date(v) : null;
}

function notesPath(churchId: string) {
  return churchCollection(churchId, NOTES);
}
function queriesPath(churchId: string) {
  return churchCollection(churchId, QUERIES);
}
function statementsPath(churchId: string) {
  return churchCollection(churchId, STATEMENTS);
}

function noteRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    serviceDate: String(fields.serviceDate),
    serviceLabel: asString(fields.serviceLabel),
    amountMinor: asNumber(fields.amountMinor),
    currency: String(fields.currency ?? 'TZS'),
    note: asString(fields.note),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

function queryRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    category: String(fields.category),
    subjectType: asString(fields.subjectType),
    subjectId: asString(fields.subjectId),
    message: String(fields.message ?? ''),
    status: String(fields.status ?? 'open'),
    resolutionNote: asString(fields.resolutionNote),
    resolvedAt: asDate(fields.resolvedAt),
    resolvedBy: asString(fields.resolvedBy),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

function statementRow(fields: Record<string, unknown>) {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    personId: String(fields.personId),
    periodFrom: String(fields.periodFrom),
    periodTo: String(fields.periodTo),
    lineCount: asNumber(fields.lineCount),
    snapshot: (fields.snapshot ?? {}) as StatementSnapshot,
    generatedAt: new Date(String(fields.generatedAt)),
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asDate(fields.deletedAt),
  };
}

async function loadOwned(
  ctx: Ctx,
  collectionPath: string,
  id: string,
  personId?: string,
) {
  const fields = await twiggaGetDocument(collectionPath, id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  if (personId && String(fields.personId) !== personId) return null;
  return fields;
}

async function personDisplayName(ctx: Ctx, personId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'people'),
    personId,
  );
  if (!fields || fields.deletedAt) return 'Member';
  if (String(fields.churchId) !== ctx.churchId) return 'Member';
  return asString(fields.displayName) ?? 'Member';
}

export async function listPrivateNotesForPersonTwigga(
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(notesPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    )
    .sort((a, b) => {
      const date = String(b.serviceDate).localeCompare(String(a.serviceDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, limit)
    .map(noteRow);
}

export async function getPrivateNoteForPersonTwigga(
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const fields = await loadOwned(ctx, notesPath(ctx.churchId), id, personId);
  return fields ? noteRow(fields) : null;
}

export async function insertPrivateNoteTwigga(
  ctx: Ctx,
  personId: string,
  body: CreatePrivateOfferingNoteBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(notesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId,
    serviceDate: body.serviceDate,
    serviceLabel: body.serviceLabel ?? null,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    note: body.note ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function updatePrivateNoteTwigga(
  ctx: Ctx,
  personId: string,
  id: string,
  body: UpdatePrivateOfferingNoteBody,
) {
  const current = await loadOwned(ctx, notesPath(ctx.churchId), id, personId);
  if (!current) return;
  await twiggaSetDocument(notesPath(ctx.churchId), id, {
    ...current,
    ...(body.serviceDate !== undefined ? { serviceDate: body.serviceDate } : {}),
    ...(body.serviceLabel !== undefined
      ? { serviceLabel: body.serviceLabel }
      : {}),
    ...(body.amountMinor !== undefined ? { amountMinor: body.amountMinor } : {}),
    ...(body.currency !== undefined ? { currency: body.currency } : {}),
    ...(body.note !== undefined ? { note: body.note } : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function softDeletePrivateNoteTwigga(
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const current = await loadOwned(ctx, notesPath(ctx.churchId), id, personId);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(notesPath(ctx.churchId), id, {
    ...current,
    deletedAt: now,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listQueriesForPersonTwigga(
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(queriesPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, limit)
    .map(queryRow);
}

export async function insertFinancialQueryTwigga(
  ctx: Ctx,
  personId: string,
  body: CreateFinancialQueryBody,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(queriesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId,
    category: body.category,
    subjectType: body.subjectType ?? null,
    subjectId: body.subjectId ?? null,
    message: body.message,
    status: 'open',
    resolutionNote: null,
    resolvedAt: null,
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getQueryForPersonTwigga(
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const fields = await loadOwned(ctx, queriesPath(ctx.churchId), id, personId);
  return fields ? queryRow(fields) : null;
}

export async function getQueryInChurchTwigga(ctx: Ctx, id: string) {
  const fields = await loadOwned(ctx, queriesPath(ctx.churchId), id);
  return fields ? queryRow(fields) : null;
}

export async function listQueriesForChurchTwigga(
  ctx: Ctx,
  opts: { status?: FinancialQueryStatus; limit: number },
) {
  const rows = await twiggaQueryDocuments(queriesPath(ctx.churchId), {
    limit: 500,
  });
  const filtered = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId)
    .filter((f) => (opts.status ? String(f.status) === opts.status : true))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, opts.limit);

  const out = [];
  for (const fields of filtered) {
    out.push({
      query: queryRow(fields),
      personDisplayName: await personDisplayName(ctx, String(fields.personId)),
    });
  }
  return out;
}

export async function updateFinancialQueryStatusTwigga(
  ctx: Ctx,
  id: string,
  input: {
    status: FinancialQueryStatus;
    resolutionNote?: string | null;
    clearResolution?: boolean;
  },
) {
  const current = await loadOwned(ctx, queriesPath(ctx.churchId), id);
  if (!current) return;
  const now = new Date().toISOString();
  const resolving = input.status === 'resolved' || input.status === 'rejected';
  const next: Record<string, unknown> = {
    ...current,
    status: input.status,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  };
  if (input.clearResolution) {
    next.resolutionNote = null;
    next.resolvedAt = null;
    next.resolvedBy = null;
  } else if (resolving) {
    next.resolutionNote = input.resolutionNote ?? null;
    next.resolvedAt = now;
    next.resolvedBy = ctx.actor.userAccountId;
  } else if (input.resolutionNote !== undefined) {
    next.resolutionNote = input.resolutionNote;
  }
  await twiggaSetDocument(queriesPath(ctx.churchId), id, next);
}

export async function listGivingQueryExportRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(queriesPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId)
    .filter((f) => {
      const day = String(f.createdAt).slice(0, 10);
      return day >= from && day <= to;
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, limit)
    .map((f) => ({
      id: String(f.id),
      personId: String(f.personId),
      category: String(f.category),
      subjectType: asString(f.subjectType),
      subjectId: asString(f.subjectId),
      status: String(f.status),
      createdAt: new Date(String(f.createdAt)),
      resolvedAt: asDate(f.resolvedAt),
    }));
}

export async function countGivingQueryExportTwigga(
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const rows = await twiggaQueryDocuments(queriesPath(ctx.churchId), {
    limit: 500,
  });
  return rows.filter((r) => {
    if (r.fields.deletedAt) return false;
    if (String(r.fields.churchId) !== ctx.churchId) return false;
    const day = String(r.fields.createdAt).slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  }).length;
}

async function listChurchDocs(ctx: Ctx, collection: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => r.fields)
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

export async function listAttributedOfferingsInPeriodTwigga(
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  const [offerings, categories] = await Promise.all([
    listChurchDocs(ctx, 'offerings'),
    listChurchDocs(ctx, 'finance_categories'),
  ]);
  const categoryById = new Map(
    categories.map((c) => [String(c.id), c] as const),
  );
  return offerings
    .filter((o) => String(o.personId) === personId)
    .filter((o) => o.status === 'verified' || o.status === 'posted')
    .filter((o) => {
      const day = String(o.serviceDate);
      return day >= periodFrom && day <= periodTo;
    })
    .sort((a, b) => String(b.serviceDate).localeCompare(String(a.serviceDate)))
    .map((o) => {
      const category = o.categoryId
        ? categoryById.get(String(o.categoryId))
        : undefined;
      return {
        id: String(o.id),
        serviceDate: String(o.serviceDate),
        amountMinor: asNumber(o.amountMinor),
        currency: String(o.currency ?? 'TZS'),
        categoryCode: category ? asString(category.code) : null,
        categoryName: category ? asString(category.name) : null,
      };
    });
}

export async function listVerifiedPartnershipContributionsInPeriodTwigga(
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  const [contributions, partnerships] = await Promise.all([
    listChurchDocs(ctx, 'partnership_contributions'),
    listChurchDocs(ctx, 'ministry_partnerships'),
  ]);
  const mine = new Set(
    partnerships
      .filter((p) => String(p.personId) === personId)
      .map((p) => String(p.id)),
  );
  return contributions
    .filter((c) => c.status === 'verified')
    .filter((c) => mine.has(String(c.partnershipId)))
    .filter((c) => {
      const day = String(c.paidOn);
      return day >= periodFrom && day <= periodTo;
    })
    .sort((a, b) => String(b.paidOn).localeCompare(String(a.paidOn)))
    .map((c) => ({
      id: String(c.id),
      paidOn: String(c.paidOn),
      amountMinor: asNumber(c.amountMinor),
      currency: String(c.currency ?? 'TZS'),
    }));
}

export async function listPostedProjectContributionsInPeriodTwigga(
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  const { listChildFinanceDocs } = await import(
    '@/modules/finance/docs-twigga'
  );
  const [childContributions, churchContributions, projects] = await Promise.all([
    listChildFinanceDocs(ctx.churchId, 'project_contributions'),
    listChurchDocs(ctx, 'project_contributions'),
    listChurchDocs(ctx, 'projects'),
  ]);
  const contributions = [...childContributions, ...churchContributions].filter(
    (c) => !c.churchId || String(c.churchId) === ctx.churchId,
  );
  const projectById = new Map(projects.map((p) => [String(p.id), p] as const));
  return contributions
    .filter((c) => String(c.personId) === personId)
    .filter((c) => c.status === 'posted')
    .filter((c) => {
      const project = projectById.get(String(c.projectId));
      return Boolean(project);
    })
    .filter((c) => {
      const day = String(c.contributedOn);
      return day >= periodFrom && day <= periodTo;
    })
    .sort((a, b) =>
      String(b.contributedOn).localeCompare(String(a.contributedOn)),
    )
    .map((c) => {
      const project = projectById.get(String(c.projectId));
      return {
        id: String(c.id),
        contributedOn: String(c.contributedOn),
        amountMinor: asNumber(c.amountMinor),
        currency: String(c.currency ?? 'TZS'),
        projectName: project ? String(project.name ?? '') : '',
        projectCode: project ? String(project.code ?? '') : '',
      };
    });
}

export async function insertGivingStatementTwigga(
  ctx: Ctx,
  personId: string,
  snapshot: StatementSnapshot,
) {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(statementsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId,
    periodFrom: snapshot.periodFrom,
    periodTo: snapshot.periodTo,
    lineCount: snapshot.lines.length,
    snapshot,
    generatedAt: snapshot.generatedAt,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function listGivingStatementsForPersonTwigga(
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(statementsPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    )
    .sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)))
    .slice(0, limit)
    .map(statementRow);
}

export async function getGivingStatementForPersonTwigga(
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const fields = await loadOwned(
    ctx,
    statementsPath(ctx.churchId),
    id,
    personId,
  );
  return fields ? statementRow(fields) : null;
}
