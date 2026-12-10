import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

/**
 * Household docs stay church-scoped CMS ops data.
 * Children never enter social/ecosystem DTOs (privacy firewall).
 */
const COLLECTION = 'households';

export type HouseholdMemberDoc = {
  id: string;
  personId: string;
  relationship: string;
  isPrimaryContact: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type HouseholdChildDoc = {
  id: string;
  name: string;
  age: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type HouseholdDoc = {
  id: string;
  churchId: string;
  label: string;
  sharedAddress: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  members: HouseholdMemberDoc[];
  children: HouseholdChildDoc[];
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function active<T extends { deletedAt: string | null }>(rows: T[]): T[] {
  return rows.filter((r) => !r.deletedAt);
}

export function toHouseholdDoc(fields: Record<string, unknown>): HouseholdDoc {
  const members = Array.isArray(fields.members) ? fields.members : [];
  const children = Array.isArray(fields.children) ? fields.children : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    label: String(fields.label),
    sharedAddress: asString(fields.sharedAddress),
    emergencyContactName: asString(fields.emergencyContactName),
    emergencyContactPhone: asString(fields.emergencyContactPhone),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    members: members
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
      .map((m) => ({
        id: String(m.id),
        personId: String(m.personId),
        relationship: String(m.relationship ?? 'member'),
        isPrimaryContact: Boolean(m.isPrimaryContact),
        createdAt: String(m.createdAt),
        updatedAt: String(m.updatedAt),
        createdBy: asString(m.createdBy),
        updatedBy: asString(m.updatedBy),
        deletedAt: asString(m.deletedAt),
      })),
    children: children
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c) => ({
        id: String(c.id),
        name: String(c.name),
        age: Number(c.age),
        createdAt: String(c.createdAt),
        updatedAt: String(c.updatedAt),
        createdBy: asString(c.createdBy),
        updatedBy: asString(c.updatedBy),
        deletedAt: asString(c.deletedAt),
      })),
  };
}

export function householdRowFromDoc(doc: HouseholdDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    label: doc.label,
    sharedAddress: doc.sharedAddress,
    emergencyContactName: doc.emergencyContactName,
    emergencyContactPhone: doc.emergencyContactPhone,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function getHouseholdTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toHouseholdDoc(fields);
}

export async function listHouseholdsTwigga(
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    limit: Math.min(options.limit * 3, 200),
    orderBy: [{ fieldPath: 'id', direction: 'ASCENDING' }],
  });
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toHouseholdDoc(r.fields);
    })
    .filter((d) => !d.deletedAt);
  if (options.cursor) {
    docs = docs.filter((d) => d.id > options.cursor!);
  }
  if (options.q) {
    const q = options.q.toLowerCase();
    docs = docs.filter((d) => d.label.toLowerCase().includes(q));
  }
  return docs.slice(0, options.limit + 1).map((d) => ({
    id: d.id,
    label: d.label,
    sharedAddress: d.sharedAddress,
    emergencyContactName: d.emergencyContactName,
    emergencyContactPhone: d.emergencyContactPhone,
  }));
}

export async function insertHouseholdTwigga(
  ctx: Ctx,
  input: {
    label: string;
    sharedAddress?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: HouseholdDoc = {
    id,
    churchId: ctx.churchId,
    label: input.label,
    sharedAddress: input.sharedAddress ?? null,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    members: [],
    children: [],
  };
  await twiggaSetDocument(path(ctx.churchId), id, { ...doc });
  return id;
}

export async function updateHouseholdTwigga(
  ctx: Ctx,
  householdId: string,
  patch: {
    label?: string;
    sharedAddress?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
  },
): Promise<void> {
  const current = await getHouseholdTwigga(ctx, householdId);
  if (!current) return;
  await twiggaSetDocument(path(ctx.churchId), householdId, {
    ...current,
    ...(patch.label !== undefined ? { label: patch.label } : {}),
    ...(patch.sharedAddress !== undefined
      ? { sharedAddress: patch.sharedAddress }
      : {}),
    ...(patch.emergencyContactName !== undefined
      ? { emergencyContactName: patch.emergencyContactName }
      : {}),
    ...(patch.emergencyContactPhone !== undefined
      ? { emergencyContactPhone: patch.emergencyContactPhone }
      : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function insertHouseholdMemberTwigga(
  ctx: Ctx,
  householdId: string,
  input: { personId: string; relationship: string; isPrimaryContact?: boolean },
): Promise<string> {
  const current = await getHouseholdTwigga(ctx, householdId);
  if (!current) throw new Error('Household not found');
  const id = newId();
  const now = new Date().toISOString();
  const member: HouseholdMemberDoc = {
    id,
    personId: input.personId,
    relationship: input.relationship,
    isPrimaryContact: input.isPrimaryContact ?? false,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), householdId, {
    ...current,
    members: [...current.members, member],
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function insertHouseholdChildTwigga(
  ctx: Ctx,
  householdId: string,
  input: { name: string; age: number },
): Promise<string> {
  const current = await getHouseholdTwigga(ctx, householdId);
  if (!current) throw new Error('Household not found');
  const id = newId();
  const now = new Date().toISOString();
  const child: HouseholdChildDoc = {
    id,
    name: input.name,
    age: input.age,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), householdId, {
    ...current,
    children: [...current.children, child],
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export function listMembersFromDoc(doc: HouseholdDoc) {
  return active(doc.members).map((m) => ({
    id: m.id,
    personId: m.personId,
    relationship: m.relationship,
    isPrimaryContact: m.isPrimaryContact,
  }));
}

export function listChildrenFromDoc(doc: HouseholdDoc) {
  return active(doc.children).map((c) => ({
    id: c.id,
    name: c.name,
    age: c.age,
  }));
}
