import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type {
  CreateEventBody,
  CreateEventTypeBody,
  ListEventsQuery,
} from './schemas';

const EVENT_TYPES = 'event_types';
const EVENTS = 'events';

export type EventTypeDoc = {
  id: string;
  churchId: string;
  code: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type EventRegistrationDoc = {
  id: string;
  personId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type EventDoc = {
  id: string;
  churchId: string;
  eventTypeId: string | null;
  organisationalUnitId: string | null;
  title: string;
  description: string | null;
  location: string | null;
  serviceDate: string;
  startsAt: string | null;
  endsAt: string | null;
  status: string;
  posterMediaId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  registrations: EventRegistrationDoc[];
};

function typesPath(churchId: string): string {
  return churchCollection(churchId, EVENT_TYPES);
}

function eventsPath(churchId: string): string {
  return churchCollection(churchId, EVENTS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toEventTypeDoc(fields: Record<string, unknown>): EventTypeDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    code: String(fields.code),
    name: String(fields.name),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function eventTypeRowFromDoc(doc: EventTypeDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    code: doc.code,
    name: doc.name,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export function toEventDoc(fields: Record<string, unknown>): EventDoc {
  const registrations = Array.isArray(fields.registrations)
    ? fields.registrations
    : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    eventTypeId: asString(fields.eventTypeId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    title: String(fields.title),
    description: asString(fields.description),
    location: asString(fields.location),
    serviceDate: String(fields.serviceDate),
    startsAt: asString(fields.startsAt),
    endsAt: asString(fields.endsAt),
    status: String(fields.status),
    posterMediaId: asString(fields.posterMediaId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    registrations: registrations
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .map((r) => ({
        id: String(r.id),
        personId: String(r.personId),
        status: String(r.status),
        createdAt: String(r.createdAt),
        updatedAt: String(r.updatedAt),
        createdBy: asString(r.createdBy),
        updatedBy: asString(r.updatedBy),
        deletedAt: asString(r.deletedAt),
      })),
  };
}

export function eventRowFromDoc(doc: EventDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    eventTypeId: doc.eventTypeId,
    organisationalUnitId: doc.organisationalUnitId,
    title: doc.title,
    description: doc.description,
    location: doc.location,
    serviceDate: doc.serviceDate,
    startsAt: doc.startsAt ? new Date(doc.startsAt) : null,
    endsAt: doc.endsAt ? new Date(doc.endsAt) : null,
    status: doc.status,
    posterMediaId: doc.posterMediaId,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function insertEventTypeTwigga(
  ctx: Ctx,
  body: CreateEventTypeBody,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(typesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export async function getEventTypeTwigga(ctx: Ctx, eventTypeId: string) {
  const fields = await twiggaGetDocument(typesPath(ctx.churchId), eventTypeId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toEventTypeDoc(fields);
}

export async function listEventTypesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(typesPath(ctx.churchId), {
    limit: 200,
    orderBy: [{ fieldPath: 'name', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toEventTypeDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(eventTypeRowFromDoc);
}

export async function getEventTypeByCodeTwigga(ctx: Ctx, code: string) {
  const rows = await twiggaQueryDocuments(typesPath(ctx.churchId), {
    filters: [{ fieldPath: 'code', op: '==', value: code }],
    limit: 1,
  });
  const row = rows[0];
  if (!row || row.fields.deletedAt) return null;
  assertTenantDoc(ctx, row.fields);
  return toEventTypeDoc(row.fields);
}

export async function insertEventTwigga(
  ctx: Ctx,
  body: CreateEventBody,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: EventDoc = {
    id,
    churchId: ctx.churchId,
    eventTypeId: body.eventTypeId ?? null,
    organisationalUnitId: body.organisationalUnitId ?? null,
    title: body.title,
    description: body.description ?? null,
    location: body.location ?? null,
    serviceDate: body.serviceDate,
    startsAt: body.startsAt ?? null,
    endsAt: body.endsAt ?? null,
    status: body.status ?? 'scheduled',
    posterMediaId: body.posterMediaId ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    registrations: [],
  };
  await twiggaSetDocument(eventsPath(ctx.churchId), id, { ...doc });
  return id;
}

export async function getEventTwigga(ctx: Ctx, eventId: string) {
  const fields = await twiggaGetDocument(eventsPath(ctx.churchId), eventId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toEventDoc({ ...fields, id: eventId });
}

export async function updateEventTwigga(
  ctx: Ctx,
  eventId: string,
  patch: {
    title?: string;
    description?: string | null;
    location?: string | null;
    serviceDate?: string;
    eventTypeId?: string | null;
    organisationalUnitId?: string | null;
    startsAt?: Date | null;
    endsAt?: Date | null;
    status?: string;
    posterMediaId?: string | null;
  },
): Promise<void> {
  const current = await getEventTwigga(ctx, eventId);
  if (!current) return;
  const next: EventDoc = {
    ...current,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.description !== undefined) next.description = patch.description;
  if (patch.location !== undefined) next.location = patch.location;
  if (patch.serviceDate !== undefined) next.serviceDate = patch.serviceDate;
  if (patch.eventTypeId !== undefined) next.eventTypeId = patch.eventTypeId;
  if (patch.organisationalUnitId !== undefined) {
    next.organisationalUnitId = patch.organisationalUnitId;
  }
  if (patch.startsAt !== undefined) {
    next.startsAt = patch.startsAt ? patch.startsAt.toISOString() : null;
  }
  if (patch.endsAt !== undefined) {
    next.endsAt = patch.endsAt ? patch.endsAt.toISOString() : null;
  }
  if (patch.status !== undefined) next.status = patch.status;
  if (patch.posterMediaId !== undefined) {
    next.posterMediaId = patch.posterMediaId;
  }
  await twiggaSetDocument(eventsPath(ctx.churchId), eventId, { ...next });
}

export async function listEventsTwigga(ctx: Ctx, query: ListEventsQuery) {
  const rows = await twiggaQueryDocuments(eventsPath(ctx.churchId), {
    limit: 200,
    orderBy: [{ fieldPath: 'serviceDate', direction: 'ASCENDING' }],
  });
  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toEventDoc({ ...r.fields, id: r.id });
    })
    .filter((d) => !d.deletedAt);
  if (query.from) {
    docs = docs.filter((d) => d.serviceDate >= query.from!);
  }
  if (query.to) {
    docs = docs.filter((d) => d.serviceDate <= query.to!);
  }
  return docs.map(eventRowFromDoc);
}

export async function getRegistrationForPersonTwigga(
  ctx: Ctx,
  eventId: string,
  personId: string,
) {
  const doc = await getEventTwigga(ctx, eventId);
  if (!doc) return null;
  const reg = doc.registrations.find(
    (r) => r.personId === personId && !r.deletedAt,
  );
  if (!reg) return null;
  return {
    id: reg.id,
    eventId,
    personId: reg.personId,
    status: reg.status,
    createdAt: new Date(reg.createdAt),
    updatedAt: new Date(reg.updatedAt),
    createdBy: reg.createdBy,
    updatedBy: reg.updatedBy,
    deletedAt: reg.deletedAt ? new Date(reg.deletedAt) : null,
  };
}

export async function listRegistrationsForEventTwigga(
  ctx: Ctx,
  eventId: string,
) {
  const doc = await getEventTwigga(ctx, eventId);
  if (!doc) return [];
  return doc.registrations
    .filter((r) => !r.deletedAt && r.status === 'registered')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 500)
    .map((reg) => ({
      id: reg.id,
      eventId,
      personId: reg.personId,
      status: reg.status,
      createdAt: new Date(reg.createdAt),
      updatedAt: new Date(reg.updatedAt),
      createdBy: reg.createdBy,
      updatedBy: reg.updatedBy,
      deletedAt: reg.deletedAt ? new Date(reg.deletedAt) : null,
    }));
}

export async function insertRegistrationTwigga(
  ctx: Ctx,
  eventId: string,
  personId: string,
): Promise<string> {
  const doc = await getEventTwigga(ctx, eventId);
  if (!doc) throw new Error('Event not found');
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(eventsPath(ctx.churchId), eventId, {
    ...doc,
    registrations: [
      ...doc.registrations,
      {
        id,
        personId,
        status: 'registered',
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
      },
    ],
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function setRegistrationStatusTwigga(
  ctx: Ctx,
  eventId: string,
  registrationId: string,
  status: string,
): Promise<void> {
  const doc = await getEventTwigga(ctx, eventId);
  if (!doc) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(eventsPath(ctx.churchId), eventId, {
    ...doc,
    registrations: doc.registrations.map((r) =>
      r.id === registrationId
        ? {
            ...r,
            status,
            updatedAt: now,
            updatedBy: ctx.actor.userAccountId,
          }
        : r,
    ),
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
}
