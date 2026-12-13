import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { listActiveUnitIdsForPerson } from '@/modules/ministries';
import type { Db } from '@/platform/db/client';
import type {
  CreateAnnouncementBody,
  UpdateAnnouncementBody,
} from './schemas';

const COLLECTION = 'announcements';

export type AnnouncementAudienceDoc = {
  id: string;
  announcementId: string;
  audienceType: string;
  organisationalUnitId: string | null;
};

export type AnnouncementReadDoc = {
  id: string;
  personId: string;
  readAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type AnnouncementDoc = {
  id: string;
  churchId: string;
  title: string;
  body: string;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  audiences: AnnouncementAudienceDoc[];
  reads: AnnouncementReadDoc[];
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toAnnouncementDoc(
  fields: Record<string, unknown>,
): AnnouncementDoc {
  const audiences = Array.isArray(fields.audiences) ? fields.audiences : [];
  const reads = Array.isArray(fields.reads) ? fields.reads : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    title: String(fields.title),
    body: String(fields.body),
    status: String(fields.status),
    publishedAt: asString(fields.publishedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    audiences: audiences
      .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
      .map((a) => ({
        id: String(a.id),
        announcementId: String(a.announcementId ?? fields.id),
        audienceType: String(a.audienceType),
        organisationalUnitId: asString(a.organisationalUnitId),
      })),
    reads: reads
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .map((r) => ({
        id: String(r.id),
        personId: String(r.personId),
        readAt: String(r.readAt),
        createdAt: String(r.createdAt),
        updatedAt: String(r.updatedAt),
        createdBy: asString(r.createdBy),
        updatedBy: asString(r.updatedBy),
        deletedAt: asString(r.deletedAt),
      })),
  };
}

export function announcementRowFromDoc(doc: AnnouncementDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    title: doc.title,
    body: doc.body,
    status: doc.status,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export function audienceRowsFromDoc(doc: AnnouncementDoc) {
  return doc.audiences.map((a) => ({
    id: a.id,
    announcementId: a.announcementId,
    audienceType: a.audienceType,
    organisationalUnitId: a.organisationalUnitId,
  }));
}

async function save(ctx: Ctx, doc: AnnouncementDoc): Promise<void> {
  await twiggaSetDocument(path(ctx.churchId), doc.id, { ...doc });
}

export async function getAnnouncementTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toAnnouncementDoc(fields);
}

export async function listAnnouncementsTwigga(
  ctx: Ctx,
  publishedOnly: boolean,
) {
  const filters = publishedOnly
    ? ([{ fieldPath: 'status', op: '==' as const, value: 'published' }] as const)
    : [];
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [...filters],
    limit: 100,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toAnnouncementDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map(announcementRowFromDoc);
}

function isVisibleToUnits(
  doc: AnnouncementDoc,
  unitIds: string[],
): boolean {
  if (doc.audiences.length === 0) return true;
  return doc.audiences.some(
    (a) =>
      a.audienceType === 'all_members' ||
      (a.audienceType === 'organisational_unit' &&
        a.organisationalUnitId != null &&
        unitIds.includes(a.organisationalUnitId)),
  );
}

export async function listAnnouncementsForMemberTwigga(
  db: Db,
  ctx: Ctx,
  personId: string,
) {
  const unitIds = await listActiveUnitIdsForPerson(db, ctx, personId);
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'published' }],
    limit: 100,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toAnnouncementDoc(r.fields);
    })
    .filter((d) => !d.deletedAt && isVisibleToUnits(d, unitIds))
    .map(announcementRowFromDoc);
}

export async function insertAnnouncementTwigga(
  ctx: Ctx,
  body: CreateAnnouncementBody,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const audiencesInput =
    body.audiences && body.audiences.length > 0
      ? body.audiences
      : [{ audienceType: 'all_members' as const }];
  const doc: AnnouncementDoc = {
    id,
    churchId: ctx.churchId,
    title: body.title,
    body: body.body,
    status: 'draft',
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    audiences: audiencesInput.map((a) => ({
      id: newId(),
      announcementId: id,
      audienceType: a.audienceType,
      organisationalUnitId:
        a.audienceType === 'organisational_unit'
          ? (a.organisationalUnitId ?? null)
          : null,
    })),
    reads: [],
  };
  await save(ctx, doc);
  return id;
}

export async function updateAnnouncementTwigga(
  ctx: Ctx,
  id: string,
  body: UpdateAnnouncementBody,
): Promise<void> {
  const current = await getAnnouncementTwigga(ctx, id);
  if (!current) return;
  await save(ctx, {
    ...current,
    ...(body.title !== undefined ? { title: body.title } : {}),
    ...(body.body !== undefined ? { body: body.body } : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function setAnnouncementStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
  opts?: { publishedAt?: Date | null },
): Promise<void> {
  const current = await getAnnouncementTwigga(ctx, id);
  if (!current) return;
  await save(ctx, {
    ...current,
    status,
    ...(opts && 'publishedAt' in opts
      ? {
          publishedAt: opts.publishedAt
            ? opts.publishedAt.toISOString()
            : null,
        }
      : {}),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function upsertAnnouncementReadTwigga(
  ctx: Ctx,
  announcementId: string,
  personId: string,
): Promise<string> {
  const current = await getAnnouncementTwigga(ctx, announcementId);
  if (!current) return newId();
  const existing = current.reads.find(
    (r) => r.personId === personId && !r.deletedAt,
  );
  if (existing) return existing.id;
  const id = newId();
  const now = new Date().toISOString();
  await save(ctx, {
    ...current,
    reads: [
      ...current.reads,
      {
        id,
        personId,
        readAt: now,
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

export async function listAudiencesForAnnouncementsTwigga(
  ctx: Ctx,
  announcementIds: string[],
) {
  const docs = await mapWithConcurrency(announcementIds, (id) =>
    getAnnouncementTwigga(ctx, id),
  );
  const out: ReturnType<typeof audienceRowsFromDoc> = [];
  for (const doc of docs) {
    if (doc) out.push(...audienceRowsFromDoc(doc));
  }
  return out.sort((a, b) => a.audienceType.localeCompare(b.audienceType));
}

export function readPersonIdsFromDoc(doc: AnnouncementDoc): Set<string> {
  return new Set(
    doc.reads.filter((r) => !r.deletedAt).map((r) => r.personId),
  );
}
