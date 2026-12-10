import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import {
  getPastoralContentTwigga,
  contentRowFromDoc,
} from './repository-twigga';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function path(churchId: string, collection: string): string {
  return churchCollection(churchId, collection);
}

async function listDocs(churchId: string, collection: string, limit = 500) {
  return twiggaQueryDocuments(path(churchId, collection), { limit });
}

async function personName(ctx: Ctx, personId: string): Promise<string | null> {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'people'),
    personId,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return asString(fields.displayName);
}

export async function listVenuesTwigga(
  ctx: Ctx,
  activeOnly?: boolean,
) {
  const rows = await listDocs(ctx.churchId, 'church_venues');
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt)
    .filter((f) => (activeOnly ? f.isActive !== false : true))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((f) => ({
      id: String(f.id),
      name: String(f.name ?? ''),
      addressLine: asString(f.addressLine),
      notes: asString(f.notes),
      isActive: f.isActive !== false,
      createdAt: String(f.createdAt),
      updatedAt: String(f.updatedAt),
    }));
}

export async function findVenueByNameTwigga(
  ctx: Ctx,
  name: string,
  exceptId?: string,
) {
  const needle = name.trim().toLowerCase();
  const rows = await listVenuesTwigga(ctx);
  return (
    rows.find(
      (v) => v.name.toLowerCase() === needle && v.id !== exceptId,
    ) ?? null
  );
}

export async function getVenueTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId, 'church_venues'), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return {
    id: String(fields.id ?? id),
    churchId: String(fields.churchId),
    name: String(fields.name ?? ''),
    addressLine: asString(fields.addressLine),
    notes: asString(fields.notes),
    isActive: fields.isActive !== false,
    createdAt: new Date(String(fields.createdAt)),
    updatedAt: new Date(String(fields.updatedAt)),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: fields.deletedAt ? new Date(String(fields.deletedAt)) : null,
  };
}

export async function saveVenueTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'church_venues'),
    String(doc.id),
    doc,
  );
}

export async function listTemplatesTwigga(
  ctx: Ctx,
  includeArchived: boolean,
  limit: number,
) {
  const rows = await listDocs(ctx.churchId, 'pastoral_templates');
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt)
    .filter((f) => (includeArchived ? true : !f.archivedAt))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, limit)
    .map((f) => ({
      id: String(f.id),
      name: String(f.name ?? ''),
      contentType: String(f.contentType ?? ''),
      payload: f.payload ?? {},
      archivedAt: f.archivedAt ? String(f.archivedAt) : null,
      createdAt: String(f.createdAt),
      updatedAt: String(f.updatedAt),
      churchId: String(f.churchId),
      deletedAt: asString(f.deletedAt),
    }));
}

export async function getTemplateTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_templates'),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return fields;
}

export async function saveTemplateTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_templates'),
    String(doc.id),
    doc,
  );
}

export async function nameTakenTemplateTwigga(
  ctx: Ctx,
  name: string,
  exceptId?: string,
) {
  const rows = await listTemplatesTwigga(ctx, true, 200);
  return rows.some(
    (t) => t.name.toLowerCase() === name.toLowerCase() && t.id !== exceptId,
  );
}

type SeriesItem = {
  id: string;
  contentId: string;
  dayNumber: number | null;
  sortOrder: number;
  title?: string;
  contentType?: string;
  status?: string;
};

export type SeriesDoc = {
  id: string;
  churchId: string;
  title: string;
  description: string | null;
  contentType: string;
  coverMediaId: string | null;
  status: string;
  durationDays: number | null;
  notifyOnPublish: boolean;
  items: SeriesItem[];
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function toSeries(fields: Record<string, unknown>): SeriesDoc {
  const items = Array.isArray(fields.items) ? fields.items : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    title: String(fields.title ?? ''),
    description: asString(fields.description),
    contentType: String(fields.contentType ?? 'devotional_programme'),
    coverMediaId: asString(fields.coverMediaId),
    status: String(fields.status ?? 'draft'),
    durationDays:
      typeof fields.durationDays === 'number' ? fields.durationDays : null,
    notifyOnPublish: fields.notifyOnPublish !== false,
    items: items
      .filter((i): i is Record<string, unknown> => !!i && typeof i === 'object')
      .map((i) => ({
        id: String(i.id),
        contentId: String(i.contentId),
        dayNumber: typeof i.dayNumber === 'number' ? i.dayNumber : null,
        sortOrder: Number(i.sortOrder ?? 0),
      })),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export async function listSeriesTwigga(ctx: Ctx) {
  const rows = await listDocs(ctx.churchId, 'pastoral_content_series');
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toSeries(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSeriesTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_content_series'),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toSeries(fields);
}

export async function saveSeriesTwigga(doc: SeriesDoc) {
  await twiggaSetDocument(
    path(doc.churchId, 'pastoral_content_series'),
    doc.id,
    { ...doc },
  );
}

export async function hydrateSeriesItemsTwigga(
  ctx: Ctx,
  items: SeriesItem[],
): Promise<SeriesItem[]> {
  const out: SeriesItem[] = [];
  for (const item of items) {
    const doc = await getPastoralContentTwigga(ctx, item.contentId);
    const row = doc ? contentRowFromDoc(doc) : null;
    out.push({
      ...item,
      title: row?.title,
      contentType: row?.contentType,
      status: row?.status,
    });
  }
  return out.sort((a, b) => {
    const day = (a.dayNumber ?? 0) - (b.dayNumber ?? 0);
    if (day !== 0) return day;
    return a.sortOrder - b.sortOrder;
  });
}

export async function contentExistsTwigga(ctx: Ctx, contentId: string) {
  const doc = await getPastoralContentTwigga(ctx, contentId);
  return Boolean(doc && !doc.deletedAt);
}

export async function getEnrolmentTwigga(
  ctx: Ctx,
  seriesId: string,
  personId: string,
) {
  const rows = await listDocs(ctx.churchId, 'member_programme_enrolments');
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      String(r.fields.seriesId) === seriesId &&
      String(r.fields.personId) === personId,
  );
  if (!match) return null;
  return {
    id: String(match.fields.id ?? match.id),
    status: String(match.fields.status ?? 'enrolled'),
    currentDayNumber: Number(match.fields.currentDayNumber ?? 1),
    completedDayNumbers: Array.isArray(match.fields.completedDayNumbers)
      ? (match.fields.completedDayNumbers as number[])
      : [],
    completedAt: asString(match.fields.completedAt),
    enrolledAt: String(match.fields.enrolledAt ?? match.fields.createdAt),
    fields: match.fields,
  };
}

export async function saveEnrolmentTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'member_programme_enrolments'),
    String(doc.id),
    doc,
  );
}

const PREVIEW_INDEX = 'pastoral_preview_index';

export async function savePreviewTokenTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_preview_tokens'),
    String(doc.id),
    doc,
  );
  await twiggaSetDocument(PREVIEW_INDEX, String(doc.tokenHash), {
    id: String(doc.tokenHash),
    churchId: ctx.churchId,
    tokenId: String(doc.id),
    deletedAt: null,
  });
}

export async function listPreviewTokensTwigga(ctx: Ctx, contentId: string) {
  const rows = await listDocs(ctx.churchId, 'pastoral_preview_tokens');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        String(f.churchId) === ctx.churchId &&
        String(f.contentId) === contentId,
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 20);
}

export async function getPreviewTokenTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_preview_tokens'),
    id,
  );
  if (!fields) return null;
  assertTenantDoc(ctx, fields);
  return fields;
}

export async function findPreviewTokenByHashTwigga(tokenHash: string) {
  const indexed = await twiggaGetDocument(PREVIEW_INDEX, tokenHash);
  if (!indexed || indexed.deletedAt) return null;
  const churchId = asString(indexed.churchId);
  const tokenId = asString(indexed.tokenId);
  if (!churchId || !tokenId) return null;
  const fields = await twiggaGetDocument(
    path(churchId, 'pastoral_preview_tokens'),
    tokenId,
  );
  if (!fields) return null;
  return fields;
}

export async function listReactionsTwigga(ctx: Ctx, contentId: string) {
  const rows = await listDocs(ctx.churchId, 'pastoral_content_reactions');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.contentId) === contentId,
    );
}

export async function findReactionTwigga(
  ctx: Ctx,
  contentId: string,
  personId: string,
) {
  const id = `${contentId}_${personId}`;
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_content_reactions'),
    id,
  );
  if (!fields) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function saveReactionTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_content_reactions'),
    String(doc.id),
    doc,
  );
}

export async function listCommentsTwigga(ctx: Ctx, contentId: string) {
  const rows = await listDocs(ctx.churchId, 'pastoral_content_comments');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        String(f.churchId) === ctx.churchId &&
        String(f.contentId) === contentId,
    )
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function getCommentTwigga(ctx: Ctx, commentId: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_content_comments'),
    commentId,
  );
  if (!fields) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function saveCommentTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_content_comments'),
    String(doc.id),
    doc,
  );
}

export async function listReportsTwigga(ctx: Ctx) {
  const rows = await listDocs(ctx.churchId, 'pastoral_content_comment_reports');
  return rows
    .map((r) => r.fields)
    .filter((f) => String(f.churchId) === ctx.churchId && !f.deletedAt);
}

export async function getReportTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_content_comment_reports'),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function saveReportTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_content_comment_reports'),
    String(doc.id),
    doc,
  );
}

export async function displayNameTwigga(ctx: Ctx, personId: string) {
  return personName(ctx, personId);
}

export async function listNoticesTwigga(ctx: Ctx) {
  const rows = await listDocs(ctx.churchId, 'pastoral_publication_notices');
  return rows
    .map((r) => r.fields)
    .filter((f) => String(f.churchId) === ctx.churchId);
}

export async function saveNoticeTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_publication_notices'),
    String(doc.id),
    doc,
  );
}

export async function getNoticeTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(
    path(ctx.churchId, 'pastoral_publication_notices'),
    id,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function listReadsTwigga(ctx: Ctx, personId: string) {
  const rows = await listDocs(ctx.churchId, 'pastoral_publication_reads');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    );
}

export async function saveReadTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    path(ctx.churchId, 'pastoral_publication_reads'),
    String(doc.id),
    doc,
  );
}

export async function getPreferenceTwigga(ctx: Ctx, personId: string) {
  const rows = await listDocs(ctx.churchId, 'communication_preferences');
  return (
    rows.find(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.personId) === personId &&
        String(r.fields.churchId) === ctx.churchId,
    )?.fields ?? null
  );
}

export async function listLibraryDocsTwigga(
  ctx: Ctx,
  collection: string,
  personId: string,
) {
  const rows = await listDocs(ctx.churchId, collection);
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    )
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function findLibraryDocTwigga(
  ctx: Ctx,
  collection: string,
  personId: string,
  contentId: string,
  includeDeleted = false,
) {
  const rows = await listDocs(ctx.churchId, collection);
  return (
    rows.find(
      (r) =>
        (includeDeleted || !r.fields.deletedAt) &&
        String(r.fields.churchId) === ctx.churchId &&
        String(r.fields.personId) === personId &&
        String(r.fields.contentId) === contentId,
    )?.fields ?? null
  );
}

export async function saveLibraryDocTwigga(
  ctx: Ctx,
  collection: string,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(path(ctx.churchId, collection), String(doc.id), doc);
}

export { newId };
