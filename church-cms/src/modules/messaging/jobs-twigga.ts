import type { Ctx } from '@/platform/auth';
import { conflict } from '@/platform/errors';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type { UpdatePreferencesBody } from './schemas';

const JOBS = 'message_jobs';
const PREFS = 'communication_preferences';
const DELIVERY_INDEX = 'message_delivery_index';
const DELIVERY_REFS = 'message_delivery_refs';

export type DeliveryDoc = {
  id: string;
  jobId: string;
  personId: string | null;
  channel: string;
  toAddress: string;
  status: string;
  providerRef: string | null;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type MessageJobDoc = {
  id: string;
  churchId: string;
  channel: string;
  templateId: string | null;
  announcementId: string | null;
  title: string | null;
  body: string | null;
  audienceType: string | null;
  organisationalUnitId: string | null;
  status: string;
  scheduledFor: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  deliveries: DeliveryDoc[];
};

function jobsPath(churchId: string): string {
  return churchCollection(churchId, JOBS);
}

function prefsPath(churchId: string): string {
  return churchCollection(churchId, PREFS);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function encodeRef(ref: string): string {
  return ref.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
}

function toDelivery(r: Record<string, unknown>, jobId: string): DeliveryDoc {
  return {
    id: String(r.id),
    jobId: String(r.jobId ?? jobId),
    personId: asString(r.personId),
    channel: String(r.channel),
    toAddress: String(r.toAddress),
    status: String(r.status),
    providerRef: asString(r.providerRef),
    error: asString(r.error),
    sentAt: asString(r.sentAt),
    createdAt: String(r.createdAt),
    updatedAt: String(r.updatedAt),
    createdBy: asString(r.createdBy),
    updatedBy: asString(r.updatedBy),
    deletedAt: asString(r.deletedAt),
  };
}

export function toMessageJobDoc(fields: Record<string, unknown>): MessageJobDoc {
  const deliveries = Array.isArray(fields.deliveries) ? fields.deliveries : [];
  const id = String(fields.id);
  return {
    id,
    churchId: String(fields.churchId),
    channel: String(fields.channel),
    templateId: asString(fields.templateId),
    announcementId: asString(fields.announcementId),
    title: asString(fields.title),
    body: asString(fields.body),
    audienceType: asString(fields.audienceType),
    organisationalUnitId: asString(fields.organisationalUnitId),
    status: String(fields.status),
    scheduledFor: asString(fields.scheduledFor),
    startedAt: asString(fields.startedAt),
    completedAt: asString(fields.completedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    deliveries: deliveries
      .filter((d): d is Record<string, unknown> => !!d && typeof d === 'object')
      .map((d) => toDelivery(d, id)),
  };
}

export function jobRowFromDoc(doc: MessageJobDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    channel: doc.channel,
    templateId: doc.templateId,
    announcementId: doc.announcementId,
    title: doc.title,
    body: doc.body,
    audienceType: doc.audienceType,
    organisationalUnitId: doc.organisationalUnitId,
    status: doc.status,
    scheduledFor: doc.scheduledFor ? new Date(doc.scheduledFor) : null,
    startedAt: doc.startedAt ? new Date(doc.startedAt) : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export function deliveryRowFromDoc(doc: DeliveryDoc) {
  return {
    id: doc.id,
    jobId: doc.jobId,
    personId: doc.personId,
    channel: doc.channel,
    toAddress: doc.toAddress,
    status: doc.status,
    providerRef: doc.providerRef,
    error: doc.error,
    sentAt: doc.sentAt ? new Date(doc.sentAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

async function loadJob(churchId: string, jobId: string) {
  const fields = await twiggaGetDocument(jobsPath(churchId), jobId);
  if (!fields || fields.deletedAt) return null;
  return toMessageJobDoc(fields);
}

async function saveJob(doc: MessageJobDoc) {
  await twiggaSetDocument(jobsPath(doc.churchId), doc.id, { ...doc });
}

async function indexDelivery(
  churchId: string,
  jobId: string,
  deliveryId: string,
) {
  await twiggaSetDocument(DELIVERY_INDEX, deliveryId, {
    churchId,
    jobId,
    deliveryId,
  });
}

async function indexRef(
  providerRef: string,
  churchId: string,
  jobId: string,
  deliveryId: string,
) {
  await twiggaSetDocument(DELIVERY_REFS, encodeRef(providerRef), {
    providerRef,
    churchId,
    jobId,
    deliveryId,
  });
}

async function locateDelivery(deliveryId: string) {
  const idx = await twiggaGetDocument(DELIVERY_INDEX, deliveryId);
  if (!idx || typeof idx.churchId !== 'string' || typeof idx.jobId !== 'string') {
    return null;
  }
  const job = await loadJob(idx.churchId, idx.jobId);
  if (!job) return null;
  const delivery = job.deliveries.find((d) => d.id === deliveryId);
  if (!delivery) return null;
  return { job, delivery };
}

export async function getPreferencesTwigga(ctx: Ctx, personId: string) {
  const rows = await twiggaQueryDocuments(prefsPath(ctx.churchId), {
    filters: [{ fieldPath: 'personId', op: '==', value: personId }],
    limit: 1,
  });
  const row = rows[0];
  if (!row || row.fields.deletedAt) return null;
  assertTenantDoc(ctx, row.fields);
  const f = row.fields;
  return {
    id: String(f.id),
    churchId: String(f.churchId),
    personId: String(f.personId),
    smsOptIn: f.smsOptIn !== false,
    whatsappOptIn: f.whatsappOptIn !== false,
    emailOptIn: f.emailOptIn !== false,
    pastoralOptIn: f.pastoralOptIn !== false,
    createdAt: new Date(String(f.createdAt)),
    updatedAt: new Date(String(f.updatedAt)),
    createdBy: asString(f.createdBy),
    updatedBy: asString(f.updatedBy),
    deletedAt: f.deletedAt ? new Date(String(f.deletedAt)) : null,
  };
}

export async function upsertPreferencesTwigga(
  ctx: Ctx,
  personId: string,
  body: UpdatePreferencesBody,
) {
  const existing = await getPreferencesTwigga(ctx, personId);
  const now = new Date().toISOString();
  if (existing) {
    await twiggaSetDocument(prefsPath(ctx.churchId), existing.id, {
      id: existing.id,
      churchId: ctx.churchId,
      personId,
      smsOptIn: body.smsOptIn ?? existing.smsOptIn,
      whatsappOptIn: body.whatsappOptIn ?? existing.whatsappOptIn,
      emailOptIn: body.emailOptIn ?? existing.emailOptIn,
      pastoralOptIn: body.pastoralOptIn ?? existing.pastoralOptIn,
      createdAt: existing.createdAt.toISOString(),
      updatedAt: now,
      createdBy: existing.createdBy,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
    return existing.id;
  }
  const id = newId();
  await twiggaSetDocument(prefsPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId,
    smsOptIn: body.smsOptIn ?? true,
    whatsappOptIn: body.whatsappOptIn ?? true,
    emailOptIn: body.emailOptIn ?? true,
    pastoralOptIn: body.pastoralOptIn ?? true,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}

export function refuseUnmigratedBlastAudience(): never {
  throw conflict(
    'Message blast audiences need people and memberships on Document DB.',
  );
}

function primaryContact(
  contacts: unknown,
  channel: 'phone' | 'email',
): string {
  if (!Array.isArray(contacts)) return '';
  const live = contacts
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
    .filter((c) => !c.deletedAt && c.channel === channel);
  live.sort((a, b) => {
    const ap = a.isPrimary === true ? 0 : 1;
    const bp = b.isPrimary === true ? 0 : 1;
    if (ap !== bp) return ap - bp;
    return String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''));
  });
  return live[0] ? String(live[0].value ?? '') : '';
}

export async function listBlastCandidatesTwigga(
  ctx: Ctx,
  audienceType: string,
  organisationalUnitId: string | undefined,
  limit: number,
) {
  const memberships = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'memberships'),
    { limit: 500 },
  );
  const active = memberships.filter(
    (m) => !m.fields.deletedAt && String(m.fields.status) === 'active',
  );
  let personIds = active.map((m) => String(m.fields.personId));
  if (audienceType === 'organisational_unit' && organisationalUnitId) {
    const parts = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'participations'),
      {
        filters: [
          {
            fieldPath: 'organisationalUnitId',
            op: '==',
            value: organisationalUnitId,
          },
          { fieldPath: 'status', op: '==', value: 'active' },
        ],
        limit: 500,
      },
    );
    const inUnit = new Set(
      parts
        .filter((p) => !p.fields.deletedAt)
        .map((p) => String(p.fields.personId)),
    );
    personIds = personIds.filter((id) => inUnit.has(id));
  }
  const prefs = await twiggaQueryDocuments(prefsPath(ctx.churchId), {
    limit: 500,
  });
  const prefByPerson = new Map<
    string,
    { smsOptIn: boolean | null; whatsappOptIn: boolean | null; emailOptIn: boolean | null }
  >();
  for (const row of prefs) {
    if (row.fields.deletedAt) continue;
    prefByPerson.set(String(row.fields.personId), {
      smsOptIn: row.fields.smsOptIn === false ? false : true,
      whatsappOptIn: row.fields.whatsappOptIn === false ? false : true,
      emailOptIn: row.fields.emailOptIn === false ? false : true,
    });
  }
  const out: Array<{
    personId: string;
    toAddress: string;
    emailAddress: string;
    smsOptIn: boolean | null;
    whatsappOptIn: boolean | null;
    emailOptIn: boolean | null;
  }> = [];
  const slice = personIds.slice(0, limit);
  const people = await mapWithConcurrency(slice, (personId) =>
    twiggaGetDocument(churchCollection(ctx.churchId, 'people'), personId),
  );
  slice.forEach((personId, i) => {
    const person = people[i];
    if (!person || person.deletedAt) return;
    const pref = prefByPerson.get(personId);
    out.push({
      personId,
      toAddress: primaryContact(person.contacts, 'phone'),
      emailAddress: primaryContact(person.contacts, 'email'),
      smsOptIn: pref?.smsOptIn ?? null,
      whatsappOptIn: pref?.whatsappOptIn ?? null,
      emailOptIn: pref?.emailOptIn ?? null,
    });
  });
  return out;
}

export async function mapPeoplePreferredLocalesTwigga(
  ctx: Ctx,
  personIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(personIds.filter(Boolean))];
  const out = new Map<string, string>();
  const people = await mapWithConcurrency(unique, (id) =>
    twiggaGetDocument(churchCollection(ctx.churchId, 'people'), id),
  );
  unique.forEach((id, i) => {
    const person = people[i];
    if (!person || person.deletedAt) return;
    out.set(id, String(person.preferredLocale ?? 'sw'));
  });
  return out;
}

export async function insertMessageJobTwigga(
  ctx: Ctx,
  input: {
    channel: string;
    title: string | null;
    body: string;
    audienceType: string;
    organisationalUnitId?: string;
    templateId?: string;
    announcementId?: string;
    scheduledFor?: Date;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: MessageJobDoc = {
    id,
    churchId: ctx.churchId,
    channel: input.channel,
    title: input.title,
    body: input.body,
    audienceType: input.audienceType,
    organisationalUnitId: input.organisationalUnitId ?? null,
    templateId: input.templateId ?? null,
    announcementId: input.announcementId ?? null,
    status: 'queued',
    scheduledFor: input.scheduledFor ? input.scheduledFor.toISOString() : null,
    startedAt: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    deliveries: [],
  };
  await saveJob(doc);
  return id;
}

export async function insertDeliveriesTwigga(
  ctx: Ctx,
  jobId: string,
  channel: string,
  recipients: { personId: string; toAddress: string }[],
) {
  if (recipients.length === 0) return;
  const job = await loadJob(ctx.churchId, jobId);
  if (!job) return;
  assertTenantDoc(ctx, job as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const added: DeliveryDoc[] = recipients.map((r) => ({
    id: newId(),
    jobId,
    personId: r.personId,
    channel,
    toAddress: r.toAddress,
    status: 'pending',
    providerRef: null,
    error: null,
    sentAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  }));
  job.deliveries = [...job.deliveries, ...added];
  job.updatedAt = now;
  job.updatedBy = ctx.actor.userAccountId;
  await saveJob(job);
  for (const d of added) {
    await indexDelivery(ctx.churchId, jobId, d.id);
  }
}

export async function getMessageJobTwigga(ctx: Ctx, id: string) {
  const doc = await loadJob(ctx.churchId, id);
  if (!doc) return null;
  assertTenantDoc(ctx, doc as unknown as Record<string, unknown>);
  return jobRowFromDoc(doc);
}

export async function countDeliveriesForJobTwigga(
  jobId: string,
  ctx?: Ctx,
): Promise<number> {
  if (!ctx) return 0;
  const doc = await loadJob(ctx.churchId, jobId);
  if (!doc) return 0;
  return doc.deliveries.filter((d) => !d.deletedAt).length;
}

export async function listDeliveriesForJobTwigga(ctx: Ctx, jobId: string) {
  const doc = await loadJob(ctx.churchId, jobId);
  if (!doc) return null;
  assertTenantDoc(ctx, doc as unknown as Record<string, unknown>);
  return doc.deliveries
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 500)
    .map(deliveryRowFromDoc);
}

export async function listMessageJobsTwigga(ctx: Ctx, limit = 50) {
  const rows = await twiggaQueryDocuments(jobsPath(ctx.churchId), {
    limit: Math.max(limit, 50),
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMessageJobDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .slice(0, limit)
    .map(jobRowFromDoc);
}

export async function listPendingDeliveriesTwigga(
  ctx: Ctx,
  jobId: string,
  limit = 500,
) {
  const doc = await loadJob(ctx.churchId, jobId);
  if (!doc) return null;
  assertTenantDoc(ctx, doc as unknown as Record<string, unknown>);
  const rows = doc.deliveries
    .filter((d) => !d.deletedAt && d.status === 'pending')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit)
    .map(deliveryRowFromDoc);
  return { job: jobRowFromDoc(doc), rows };
}

export async function markDeliverySentTwigga(
  deliveryId: string,
  providerRef: string,
) {
  const located = await locateDelivery(deliveryId);
  if (!located) return;
  const now = new Date().toISOString();
  located.job.deliveries = located.job.deliveries.map((d) =>
    d.id === deliveryId
      ? {
          ...d,
          status: 'sent',
          providerRef,
          sentAt: now,
          error: null,
          updatedAt: now,
        }
      : d,
  );
  located.job.updatedAt = now;
  await saveJob(located.job);
  await indexRef(
    providerRef,
    located.job.churchId,
    located.job.id,
    deliveryId,
  );
}

export async function markDeliveryFailedTwigga(
  deliveryId: string,
  error: string,
) {
  const located = await locateDelivery(deliveryId);
  if (!located) return;
  const now = new Date().toISOString();
  located.job.deliveries = located.job.deliveries.map((d) =>
    d.id === deliveryId
      ? {
          ...d,
          status: 'failed',
          error: error.slice(0, 500),
          updatedAt: now,
        }
      : d,
  );
  located.job.updatedAt = now;
  await saveJob(located.job);
}

export async function markDeliveryStatusByProviderRefTwigga(
  providerRef: string,
  status: 'delivered' | 'failed' | 'sent',
  error?: string,
) {
  const idx = await twiggaGetDocument(DELIVERY_REFS, encodeRef(providerRef));
  if (
    !idx ||
    typeof idx.churchId !== 'string' ||
    typeof idx.jobId !== 'string' ||
    typeof idx.deliveryId !== 'string'
  ) {
    return null;
  }
  const job = await loadJob(idx.churchId, idx.jobId);
  if (!job) return null;
  const current = job.deliveries.find((d) => d.id === idx.deliveryId);
  if (!current) return null;
  const now = new Date().toISOString();
  job.deliveries = job.deliveries.map((d) =>
    d.id === current.id
      ? {
          ...d,
          status,
          error: error ? error.slice(0, 500) : d.error,
          updatedAt: now,
          sentAt: status === 'sent' ? (d.sentAt ?? now) : d.sentAt,
        }
      : d,
  );
  job.updatedAt = now;
  await saveJob(job);
  return deliveryRowFromDoc(current);
}

export async function findDeliveryByBriqRefsTwigga(refs: {
  jobId?: string;
  messageId?: string;
}) {
  const candidates = [
    refs.jobId ? `briq:job:${refs.jobId}` : null,
    refs.messageId ? `briq:msg:${refs.messageId}` : null,
    refs.jobId ?? null,
    refs.messageId ?? null,
  ].filter((v): v is string => !!v);

  for (const ref of candidates) {
    const idx = await twiggaGetDocument(DELIVERY_REFS, encodeRef(ref));
    if (
      !idx ||
      typeof idx.churchId !== 'string' ||
      typeof idx.jobId !== 'string' ||
      typeof idx.deliveryId !== 'string'
    ) {
      continue;
    }
    const job = await loadJob(idx.churchId, idx.jobId);
    const current = job?.deliveries.find((d) => d.id === idx.deliveryId);
    if (current) return deliveryRowFromDoc(current);
  }
  return null;
}

export async function updateDeliveryProviderRefTwigga(
  deliveryId: string,
  providerRef: string,
) {
  const located = await locateDelivery(deliveryId);
  if (!located) return;
  const now = new Date().toISOString();
  located.job.deliveries = located.job.deliveries.map((d) =>
    d.id === deliveryId ? { ...d, providerRef, updatedAt: now } : d,
  );
  located.job.updatedAt = now;
  await saveJob(located.job);
  await indexRef(
    providerRef,
    located.job.churchId,
    located.job.id,
    deliveryId,
  );
}

export async function setJobStatusTwigga(
  ctx: Ctx,
  jobId: string,
  status: 'queued' | 'sending' | 'completed' | 'failed' | 'cancelled',
  opts?: { started?: boolean; completed?: boolean },
) {
  const job = await loadJob(ctx.churchId, jobId);
  if (!job) return;
  assertTenantDoc(ctx, job as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  job.status = status;
  job.updatedBy = ctx.actor.userAccountId;
  job.updatedAt = now;
  if (opts?.started) job.startedAt = now;
  if (opts?.completed) job.completedAt = now;
  await saveJob(job);
}

export async function countDeliveryStatusesTwigga(
  jobId: string,
  ctx?: Ctx,
) {
  const out: Record<string, number> = {};
  if (!ctx) return out;
  const job = await loadJob(ctx.churchId, jobId);
  if (!job) return out;
  for (const d of job.deliveries) {
    if (d.deletedAt) continue;
    out[d.status] = (out[d.status] ?? 0) + 1;
  }
  return out;
}
