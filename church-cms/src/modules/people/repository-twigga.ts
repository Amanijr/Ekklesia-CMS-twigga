import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { getMembershipForPersonTwigga } from '@/modules/membership/repository-twigga';
import type { InsertPersonInput } from './repository';

const COLLECTION = 'people';
const PARTICIPATIONS = 'participations';
const UNITS = 'organisational_units';

export type PersonContactDoc = {
  id: string;
  channel: string;
  value: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PersonDoc = {
  id: string;
  churchId: string;
  displayName: string;
  fullName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  preferredLocale: string;
  directoryOptIn: boolean;
  photoMediaId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  contacts: PersonContactDoc[];
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toPersonDoc(fields: Record<string, unknown>): PersonDoc {
  const contacts = Array.isArray(fields.contacts) ? fields.contacts : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    displayName: String(fields.displayName),
    fullName: asString(fields.fullName),
    dateOfBirth: asString(fields.dateOfBirth),
    gender: asString(fields.gender),
    preferredLocale: String(fields.preferredLocale ?? 'sw'),
    directoryOptIn: fields.directoryOptIn === true,
    photoMediaId: asString(fields.photoMediaId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    contacts: contacts
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c) => ({
        id: String(c.id),
        channel: String(c.channel),
        value: String(c.value),
        isPrimary: c.isPrimary === true,
        createdAt: String(c.createdAt ?? fields.createdAt),
        updatedAt: String(c.updatedAt ?? fields.updatedAt),
        createdBy: asString(c.createdBy),
        updatedBy: asString(c.updatedBy),
        deletedAt: asString(c.deletedAt),
      })),
  };
}

function personListRow(doc: PersonDoc) {
  return {
    id: doc.id,
    displayName: doc.displayName,
    fullName: doc.fullName,
    dateOfBirth: doc.dateOfBirth,
    preferredLocale: doc.preferredLocale,
    directoryOptIn: doc.directoryOptIn,
    photoMediaId: doc.photoMediaId,
    createdAt: new Date(doc.createdAt),
  };
}

async function loadPerson(ctx: Ctx, personId: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), personId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toPersonDoc(fields);
}

async function savePerson(doc: PersonDoc) {
  await twiggaSetDocument(path(doc.churchId), doc.id, { ...doc });
}

function activeContacts(doc: PersonDoc) {
  return doc.contacts
    .filter((c) => !c.deletedAt)
    .map((c) => ({
      id: c.id,
      channel: c.channel,
      value: c.value,
      isPrimary: c.isPrimary,
    }));
}

export async function listPeopleForChurchTwigga(
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    limit: 500,
    orderBy: [{ fieldPath: 'displayName', direction: 'ASCENDING' }],
  });
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPersonDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (options.cursor) {
    docs = docs.filter((d) => d.id > options.cursor!);
  }
  if (options.q) {
    const q = options.q.toLowerCase();
    docs = docs.filter(
      (d) =>
        d.displayName.toLowerCase().includes(q) ||
        (d.fullName ?? '').toLowerCase().includes(q),
    );
  }
  const membershipIds = new Set<string>();
  const membershipRows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'memberships'),
    { limit: 500 },
  );
  for (const row of membershipRows) {
    if (row.fields.deletedAt) continue;
    membershipIds.add(String(row.fields.personId));
  }
  docs = docs.filter((d) => membershipIds.has(d.id));
  return docs.slice(0, options.limit + 1).map(personListRow);
}

export async function getPersonInChurchTwigga(ctx: Ctx, personId: string) {
  const doc = await loadPerson(ctx, personId);
  if (!doc) return null;
  const membership = await getMembershipForPersonTwigga(ctx, personId);
  if (!membership) return null;
  return personListRow(doc);
}

export async function listContactsForPersonTwigga(
  ctx: Ctx,
  personId: string,
) {
  const doc = await loadPerson(ctx, personId);
  if (!doc) return [];
  return activeContacts(doc);
}

export async function insertPersonTwigga(
  ctx: Ctx,
  input: InsertPersonInput,
): Promise<string> {
  const personId = newId();
  const now = new Date().toISOString();
  const contacts: PersonContactDoc[] = [];
  if (input.phoneE164) {
    contacts.push({
      id: newId(),
      channel: 'phone',
      value: input.phoneE164,
      isPrimary: true,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
  }
  if (input.email) {
    contacts.push({
      id: newId(),
      channel: 'email',
      value: input.email,
      isPrimary: !input.phoneE164,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
  }
  const doc: PersonDoc = {
    id: personId,
    churchId: ctx.churchId,
    displayName: input.displayName,
    fullName: input.fullName ?? null,
    dateOfBirth: input.dateOfBirth ?? null,
    gender: null,
    preferredLocale: input.preferredLocale ?? 'sw',
    directoryOptIn: input.directoryOptIn ?? false,
    photoMediaId: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    contacts,
  };
  await savePerson(doc);
  return personId;
}

export async function updatePersonRowTwigga(
  ctx: Ctx,
  personId: string,
  patch: {
    displayName?: string;
    fullName?: string | null;
    dateOfBirth?: string | null;
    preferredLocale?: string;
    directoryOptIn?: boolean;
    photoMediaId?: string | null;
  },
) {
  const current = await loadPerson(ctx, personId);
  if (!current) return;
  if (patch.displayName !== undefined) current.displayName = patch.displayName;
  if (patch.fullName !== undefined) current.fullName = patch.fullName;
  if (patch.dateOfBirth !== undefined) current.dateOfBirth = patch.dateOfBirth;
  if (patch.preferredLocale !== undefined) {
    current.preferredLocale = patch.preferredLocale;
  }
  if (patch.directoryOptIn !== undefined) {
    current.directoryOptIn = patch.directoryOptIn;
  }
  if (patch.photoMediaId !== undefined) {
    current.photoMediaId = patch.photoMediaId;
  }
  current.updatedAt = new Date().toISOString();
  current.updatedBy = ctx.actor.userAccountId;
  await savePerson(current);
}

export async function findContactByChannelValueTwigga(
  ctx: Ctx,
  personId: string,
  channel: 'phone' | 'email',
  value: string,
) {
  const doc = await loadPerson(ctx, personId);
  if (!doc) return null;
  const contact = doc.contacts.find(
    (c) => c.channel === channel && c.value === value,
  );
  if (!contact) return null;
  return {
    id: contact.id,
    personId,
    channel: contact.channel,
    value: contact.value,
    isPrimary: contact.isPrimary,
    createdAt: new Date(contact.createdAt),
    updatedAt: new Date(contact.updatedAt),
    createdBy: contact.createdBy,
    updatedBy: contact.updatedBy,
    deletedAt: contact.deletedAt ? new Date(contact.deletedAt) : null,
  };
}

export async function insertOrReviveContactTwigga(
  ctx: Ctx,
  personId: string,
  input: { channel: 'phone' | 'email'; value: string; isPrimary: boolean },
) {
  const current = await loadPerson(ctx, personId);
  if (!current) return null;
  const now = new Date().toISOString();
  const existing = current.contacts.find(
    (c) => c.channel === input.channel && c.value === input.value,
  );
  if (input.isPrimary) {
    current.contacts = current.contacts.map((c) =>
      c.channel === input.channel &&
      c.isPrimary &&
      !(existing && c.id === existing.id)
        ? { ...c, isPrimary: false, updatedAt: now, updatedBy: ctx.actor.userAccountId }
        : c,
    );
  }
  if (existing) {
    existing.deletedAt = null;
    existing.isPrimary = input.isPrimary;
    existing.updatedAt = now;
    existing.updatedBy = ctx.actor.userAccountId;
  } else {
    current.contacts.push({
      id: newId(),
      channel: input.channel,
      value: input.value,
      isPrimary: input.isPrimary,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
  }
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await savePerson(current);
  const match = current.contacts.find(
    (c) => c.channel === input.channel && c.value === input.value && !c.deletedAt,
  );
  return match?.id ?? null;
}

export async function upsertPrimaryContactTwigga(
  ctx: Ctx,
  personId: string,
  channel: 'phone' | 'email',
  value: string | null,
) {
  const current = await loadPerson(ctx, personId);
  if (!current) return;
  const now = new Date().toISOString();
  if (value === null) {
    current.contacts = current.contacts.map((c) =>
      c.channel === channel
        ? { ...c, deletedAt: now, updatedAt: now, updatedBy: ctx.actor.userAccountId }
        : c,
    );
  } else {
    const live = current.contacts.filter(
      (c) => c.channel === channel && !c.deletedAt,
    );
    const primary = live.find((c) => c.isPrimary) ?? live[0];
    if (primary) {
      primary.value = value;
      primary.isPrimary = true;
      primary.updatedAt = now;
      primary.updatedBy = ctx.actor.userAccountId;
    } else {
      current.contacts.push({
        id: newId(),
        channel,
        value,
        isPrimary: true,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
      });
    }
  }
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await savePerson(current);
}

export async function clearPrimaryForChannelTwigga(
  ctx: Ctx,
  personId: string,
  channel: 'phone' | 'email',
  exceptId?: string,
) {
  const current = await loadPerson(ctx, personId);
  if (!current) return;
  const now = new Date().toISOString();
  current.contacts = current.contacts.map((c) =>
    c.channel === channel && c.isPrimary && c.id !== exceptId
      ? { ...c, isPrimary: false, updatedAt: now, updatedBy: ctx.actor.userAccountId }
      : c,
  );
  current.updatedAt = now;
  current.updatedBy = ctx.actor.userAccountId;
  await savePerson(current);
}

export async function listDirectoryOptInsTwigga(
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    limit: 500,
  });
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPersonDoc(r.fields);
    })
    .filter((d) => !d.deletedAt && d.directoryOptIn)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (options.cursor) {
    docs = docs.filter((d) => d.id > options.cursor!);
  }
  if (options.q) {
    const q = options.q.toLowerCase();
    docs = docs.filter((d) => d.displayName.toLowerCase().includes(q));
  }
  return docs.slice(0, options.limit + 1).map((d) => ({
    id: d.id,
    displayName: d.displayName,
    photoMediaId: d.photoMediaId,
  }));
}

export async function listActiveMinistriesForPersonTwigga(
  ctx: Ctx,
  personId: string,
) {
  const parts = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, PARTICIPATIONS),
    {
      filters: [
        { fieldPath: 'personId', op: '==', value: personId },
        { fieldPath: 'status', op: '==', value: 'active' },
      ],
      limit: 200,
    },
  );
  const units = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, UNITS),
    { limit: 500 },
  );
  const unitMap = new Map<
    string,
    { name: string; deleted: boolean }
  >();
  for (const u of units) {
    unitMap.set(String(u.fields.id), {
      name: String(u.fields.name ?? ''),
      deleted: Boolean(u.fields.deletedAt),
    });
  }
  const out: Array<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }> = [];
  for (const row of parts) {
    if (row.fields.deletedAt) continue;
    const unitId = String(row.fields.organisationalUnitId);
    const unit = unitMap.get(unitId);
    if (!unit || unit.deleted) continue;
    out.push({
      organisationalUnitId: unitId,
      name: unit.name,
      roleInUnit: asString(row.fields.roleInUnit),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export async function findPersonIdByContactTwigga(
  ctx: Ctx,
  channel: 'phone' | 'email',
  value: string,
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), { limit: 500 });
  const needle = channel === 'email' ? value.toLowerCase() : value;
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    assertTenantDoc(ctx, row.fields);
    const doc = toPersonDoc(row.fields);
    const match = doc.contacts.find((c) => {
      if (c.deletedAt || c.channel !== channel) return false;
      return channel === 'email'
        ? c.value.toLowerCase() === needle
        : c.value === needle;
    });
    if (!match) continue;
    const membership = await getMembershipForPersonTwigga(ctx, doc.id);
    if (membership) return doc.id;
  }
  return null;
}

export async function findPersonIdForUserTwigga(ctx: Ctx) {
  if (ctx.actor.personId) return ctx.actor.personId;
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'organisation_users'),
    {
      filters: [
        {
          fieldPath: 'userAccountId',
          op: '==',
          value: ctx.actor.userAccountId,
        },
      ],
      limit: 10,
    },
  );
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.status ?? 'active') === 'active',
  );
  return match ? asString(match.fields.personId) : null;
}

export async function findLoginAccountForPersonInChurchTwigga(
  ctx: Ctx,
  personId: string,
) {
  const person = await loadPerson(ctx, personId);
  if (!person) return null;
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'organisation_users'),
    {
      filters: [{ fieldPath: 'personId', op: '==', value: personId }],
      limit: 10,
    },
  );
  const match = rows.find((r) => !r.fields.deletedAt);
  if (!match) return null;
  const userAccountId = asString(match.fields.userAccountId);
  if (!userAccountId) return null;
  const account = await twiggaGetDocument('identity/user_accounts', userAccountId);
  return {
    organisationUserId: String(match.fields.id),
    organisationUserStatus: String(match.fields.status ?? 'active'),
    userAccountId,
    email: asString(account?.email) ?? asString(match.fields.email),
    phoneE164:
      asString(account?.phoneE164) ?? asString(match.fields.phoneE164),
    accountStatus: String(account?.status ?? match.fields.accountStatus ?? 'active'),
    preferredLocale: person.preferredLocale,
    displayName: person.displayName,
  };
}
