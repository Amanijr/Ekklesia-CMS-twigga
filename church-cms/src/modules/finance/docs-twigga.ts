import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const TIMESTAMP_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  'postedAt',
  'verifiedAt',
  'rejectedAt',
  'completedAt',
  'approvedAt',
  'paidAt',
  'publishedAt',
  'closedAt',
  'followedUpAt',
  'decidedAt',
]);

export function hydrateFinanceRow(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const row: Record<string, unknown> = { ...fields };
  for (const key of TIMESTAMP_KEYS) {
    if (!(key in row)) continue;
    row[key] = row[key] ? new Date(String(row[key])) : null;
  }
  return row;
}

export function serializeFinanceRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

export async function listChurchFinanceDocs(
  ctx: Ctx,
  collection: string,
): Promise<Record<string, unknown>[]> {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return hydrateFinanceRow({ ...r.fields, id: r.fields.id ?? r.id });
    })
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

export async function getChurchFinanceDoc(
  ctx: Ctx,
  collection: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, collection),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return hydrateFinanceRow({ ...fields, id: fields.id ?? id });
}

export async function saveChurchFinanceDoc(
  ctx: Ctx,
  collection: string,
  doc: Record<string, unknown>,
): Promise<void> {
  await twiggaSetDocument(
    churchCollection(ctx.churchId, collection),
    String(doc.id),
    serializeFinanceRow({ ...doc, churchId: ctx.churchId }),
  );
}

export async function patchChurchFinanceDoc(
  ctx: Ctx,
  collection: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const current = await twiggaGetDocument(
    churchCollection(ctx.churchId, collection),
    id,
  );
  if (!current || current.deletedAt) return;
  assertTenantDoc(ctx, current);
  await saveChurchFinanceDoc(ctx, collection, {
    ...current,
    ...patch,
    id,
    updatedAt: new Date().toISOString(),
  });
}

function childPath(collection: string) {
  return `finance_children_${collection}`;
}

export async function listChildFinanceDocs(
  collection: string,
): Promise<Record<string, unknown>[]> {
  const rows = await twiggaQueryDocuments(childPath(collection), { limit: 500 });
  return rows
    .map((r) => hydrateFinanceRow({ ...r.fields, id: r.fields.id ?? r.id }))
    .filter((f) => !f.deletedAt);
}

export async function getChildFinanceDoc(
  collection: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  const fields = await twiggaGetDocument(childPath(collection), id);
  if (!fields || fields.deletedAt) return null;
  return hydrateFinanceRow({ ...fields, id: fields.id ?? id });
}

export async function saveChildFinanceDoc(
  collection: string,
  doc: Record<string, unknown>,
): Promise<void> {
  await twiggaSetDocument(
    childPath(collection),
    String(doc.id),
    serializeFinanceRow(doc),
  );
}

export async function patchChildFinanceDoc(
  collection: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const current = await twiggaGetDocument(childPath(collection), id);
  if (!current || current.deletedAt) return;
  await saveChildFinanceDoc(collection, {
    ...current,
    ...patch,
    id,
    updatedAt: new Date().toISOString(),
  });
}

export function auditStamp(ctx: Ctx) {
  const now = new Date().toISOString();
  return {
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
}
