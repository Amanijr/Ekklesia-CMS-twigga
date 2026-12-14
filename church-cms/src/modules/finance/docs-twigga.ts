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
    { limit: 200 },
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

/** Nested finance rows stay under the church tenant, same as journals/funds. */
export function financeChildCollection(
  churchId: string,
  collection: string,
): string {
  return churchCollection(churchId, collection);
}

export async function listChildFinanceDocs(
  churchId: string,
  collection: string,
): Promise<Record<string, unknown>[]> {
  const rows = await twiggaQueryDocuments(
    financeChildCollection(churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => hydrateFinanceRow({ ...r.fields, id: r.fields.id ?? r.id }))
    .filter((f) => !f.deletedAt && (!f.churchId || String(f.churchId) === churchId));
}

export async function getChildFinanceDoc(
  churchId: string,
  collection: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  const fields = await twiggaGetDocument(
    financeChildCollection(churchId, collection),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  if (fields.churchId && String(fields.churchId) !== churchId) return null;
  return hydrateFinanceRow({ ...fields, id: fields.id ?? id });
}

export async function saveChildFinanceDoc(
  churchId: string,
  collection: string,
  doc: Record<string, unknown>,
): Promise<void> {
  await twiggaSetDocument(
    financeChildCollection(churchId, collection),
    String(doc.id),
    serializeFinanceRow({ ...doc, churchId }),
  );
}

export async function patchChildFinanceDoc(
  churchId: string,
  collection: string,
  id: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const current = await twiggaGetDocument(
    financeChildCollection(churchId, collection),
    id,
  );
  if (!current || current.deletedAt) return;
  if (current.churchId && String(current.churchId) !== churchId) return;
  await saveChildFinanceDoc(churchId, collection, {
    ...current,
    ...patch,
    id,
    churchId,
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
