import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import {
  CODE_NAMESPACES,
  codeNamespaceForUnitKind,
  type CodeNamespaceKey,
} from './constants';
import type {
  CreateUnitBody,
  ListUnitsQuery,
  UpdateUnitBody,
} from './schemas';

const UNITS = 'organisational_units';
const SEQUENCES = 'code_sequences';

export type OrgUnitDoc = {
  id: string;
  churchId: string;
  parentId: string | null;
  code: string;
  kind: string;
  name: string;
  description: string | null;
  status: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function unitsPath(churchId: string): string {
  return churchCollection(churchId, UNITS);
}

function sequencesPath(churchId: string): string {
  return churchCollection(churchId, SEQUENCES);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toUnitDoc(fields: Record<string, unknown>): OrgUnitDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    parentId: asString(fields.parentId),
    code: String(fields.code),
    kind: String(fields.kind),
    name: String(fields.name),
    description: asString(fields.description),
    status: String(fields.status),
    metadata:
      fields.metadata && typeof fields.metadata === 'object'
        ? (fields.metadata as Record<string, unknown>)
        : {},
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function unitRowFromDoc(doc: OrgUnitDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    parentId: doc.parentId,
    code: doc.code,
    kind: doc.kind,
    name: doc.name,
    description: doc.description,
    status: doc.status,
    metadata: doc.metadata,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

/** Twigga replacement for allocateChurchCode (read-modify-write counter doc). */
export async function allocateChurchCodeTwigga(
  churchId: string,
  key: CodeNamespaceKey,
): Promise<string> {
  const { namespace, prefix } = CODE_NAMESPACES[key];
  const fields = await twiggaGetDocument(sequencesPath(churchId), namespace);
  const nextValue =
    typeof fields?.nextValue === 'number' && Number.isFinite(fields.nextValue)
      ? fields.nextValue
      : 1;
  await twiggaSetDocument(sequencesPath(churchId), namespace, {
    churchId,
    namespace,
    nextValue: nextValue + 1,
    updatedAt: new Date().toISOString(),
  });
  return `${prefix}-${String(nextValue).padStart(6, '0')}`;
}

export async function listUnitsTwigga(ctx: Ctx, query: ListUnitsQuery) {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.kind) {
    filters.push({ fieldPath: 'kind', op: '==', value: query.kind });
  }
  if (query.status) {
    filters.push({ fieldPath: 'status', op: '==', value: query.status });
  }
  const rows = await twiggaQueryDocuments(unitsPath(ctx.churchId), {
    filters,
    limit: query.limit,
    orderBy: [{ fieldPath: 'name', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toUnitDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(unitRowFromDoc);
}

export async function listAllUnitParentEdgesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(unitsPath(ctx.churchId), {
    limit: 500,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toUnitDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map((d) => ({ id: d.id, parentId: d.parentId }));
}

export async function getUnitTwigga(ctx: Ctx, unitId: string) {
  const fields = await twiggaGetDocument(unitsPath(ctx.churchId), unitId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toUnitDoc(fields);
}

export async function insertUnitTwigga(
  ctx: Ctx,
  body: CreateUnitBody,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const code = await allocateChurchCodeTwigga(
    ctx.churchId,
    codeNamespaceForUnitKind(body.kind),
  );
  const doc: OrgUnitDoc = {
    id,
    churchId: ctx.churchId,
    parentId: body.parentId ?? null,
    code,
    kind: body.kind,
    name: body.name,
    description: body.description ?? null,
    status: body.status ?? 'active',
    metadata: body.metadata ?? {},
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(unitsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function updateUnitTwigga(
  ctx: Ctx,
  unitId: string,
  body: UpdateUnitBody,
): Promise<void> {
  const current = await getUnitTwigga(ctx, unitId);
  if (!current) return;
  await twiggaSetDocument(unitsPath(ctx.churchId), unitId, {
    ...current,
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.description !== undefined
      ? { description: body.description }
      : {}),
    ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    ...(body.metadata !== undefined ? { metadata: body.metadata } : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}
