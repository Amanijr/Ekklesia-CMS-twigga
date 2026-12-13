import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { validationFailed } from '@/platform/errors';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type {
  CreatePastoralContentBody,
  ListPastoralContentsQuery,
  UpdatePastoralContentBody,
} from './schemas';
import { parseYouTubeUrl } from './external-video';

const COLLECTION = 'pastoral_contents';

export type PastoralAudienceDoc = {
  id: string;
  churchId: string;
  contentId: string;
  audienceType: string;
  organisationalUnitId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PastoralMediaDoc = {
  id: string;
  churchId: string;
  contentId: string;
  mediaAssetId: string | null;
  role: string;
  sortOrder: number;
  altText: string | null;
  aspect: string | null;
  focalX: string | null;
  focalY: string | null;
  posterMediaAssetId: string | null;
  externalProvider: string | null;
  externalUrl: string | null;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PastoralTranslationDoc = {
  id: string;
  churchId: string;
  contentId: string;
  language: string;
  title: string;
  summary: string | null;
  body: string | null;
  verseText: string | null;
  prayerPoints: unknown;
  reflectionQuestions: unknown;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PastoralMinistryTagDoc = {
  id: string;
  churchId: string;
  contentId: string;
  organisationalUnitId: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PastoralVersionDoc = {
  id: string;
  churchId: string;
  contentId: string;
  versionNo: number;
  snapshot: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

export type PastoralContentDoc = {
  id: string;
  churchId: string;
  contentType: string;
  title: string;
  summary: string | null;
  body: string | null;
  bodyFormat: string;
  scriptureReferences: unknown;
  reflectionQuestions: unknown;
  prayerPoints: unknown;
  verseText: string | null;
  bibleTranslation: string | null;
  speakerName: string | null;
  sermonDate: string | null;
  authorLabel: string | null;
  estimatedReadMinutes: number | null;
  durationSeconds: number | null;
  coverMediaId: string | null;
  textBackgroundId: string | null;
  categoryId: string | null;
  seriesId: string | null;
  organisationalUnitId: string | null;
  authoringUnitId: string | null;
  eventId: string | null;
  venueId: string | null;
  editedAt: string | null;
  shareEnabled: boolean;
  primaryLanguage: string;
  sourceKind: string;
  status: string;
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  scheduledPublishAt: string | null;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  audiences: PastoralAudienceDoc[];
  media: PastoralMediaDoc[];
  translations: PastoralTranslationDoc[];
  ministryTags: PastoralMinistryTagDoc[];
  versions: PastoralVersionDoc[];
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function active<T extends { deletedAt: string | null }>(rows: T[]): T[] {
  return rows.filter((r) => !r.deletedAt);
}

function resolveMediaLink(
  link: NonNullable<CreatePastoralContentBody['media']>[number],
  index: number,
) {
  let externalProvider: string | null = null;
  let externalUrl: string | null = null;
  let externalId: string | null = null;
  let role = link.role ?? 'attachment';

  if (link.external?.url) {
    const yt = parseYouTubeUrl(link.external.url);
    if (!yt) {
      throw validationFailed([
        {
          field: `media.${index}.external.url`,
          code: 'invalid_youtube',
          message: 'Only YouTube watch, live, shorts, or youtu.be links are allowed',
        },
      ]);
    }
    externalProvider = 'youtube';
    externalUrl = yt.url;
    externalId = yt.id;
    role = 'video';
  }

  if (!link.mediaAssetId && !externalId) {
    throw validationFailed([
      {
        field: `media.${index}.mediaAssetId`,
        code: 'required',
        message: 'mediaAssetId or external.url is required',
      },
    ]);
  }

  return {
    mediaAssetId: link.mediaAssetId ?? null,
    role,
    sortOrder: link.sortOrder ?? index,
    altText: link.altText ?? null,
    aspect: link.aspect ?? null,
    focalX: link.focal?.x != null ? String(link.focal.x) : null,
    focalY: link.focal?.y != null ? String(link.focal.y) : null,
    posterMediaAssetId: link.posterMediaAssetId ?? null,
    externalProvider,
    externalUrl,
    externalId,
    durationSeconds: link.durationSeconds,
  };
}

function toAudience(fields: Record<string, unknown>): PastoralAudienceDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    contentId: String(fields.contentId),
    audienceType: String(fields.audienceType),
    organisationalUnitId: asString(fields.organisationalUnitId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function toMedia(fields: Record<string, unknown>): PastoralMediaDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    contentId: String(fields.contentId),
    mediaAssetId: asString(fields.mediaAssetId),
    role: String(fields.role ?? 'attachment'),
    sortOrder: Number(fields.sortOrder ?? 0),
    altText: asString(fields.altText),
    aspect: asString(fields.aspect),
    focalX: asString(fields.focalX),
    focalY: asString(fields.focalY),
    posterMediaAssetId: asString(fields.posterMediaAssetId),
    externalProvider: asString(fields.externalProvider),
    externalUrl: asString(fields.externalUrl),
    externalId: asString(fields.externalId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function toTranslation(fields: Record<string, unknown>): PastoralTranslationDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    contentId: String(fields.contentId),
    language: String(fields.language),
    title: String(fields.title),
    summary: asString(fields.summary),
    body: asString(fields.body),
    verseText: asString(fields.verseText),
    prayerPoints: fields.prayerPoints ?? [],
    reflectionQuestions: fields.reflectionQuestions ?? [],
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function toTag(fields: Record<string, unknown>): PastoralMinistryTagDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    contentId: String(fields.contentId),
    organisationalUnitId: String(fields.organisationalUnitId),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function toVersion(fields: Record<string, unknown>): PastoralVersionDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    contentId: String(fields.contentId),
    versionNo: Number(fields.versionNo ?? 0),
    snapshot:
      fields.snapshot && typeof fields.snapshot === 'object'
        ? (fields.snapshot as Record<string, unknown>)
        : {},
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function toContentDoc(fields: Record<string, unknown>): PastoralContentDoc {
  const id = String(fields.id);
  const churchId = String(fields.churchId);
  const audiences = Array.isArray(fields.audiences) ? fields.audiences : [];
  const media = Array.isArray(fields.media) ? fields.media : [];
  const translations = Array.isArray(fields.translations)
    ? fields.translations
    : [];
  const ministryTags = Array.isArray(fields.ministryTags)
    ? fields.ministryTags
    : [];
  const versions = Array.isArray(fields.versions) ? fields.versions : [];
  return {
    id,
    churchId,
    contentType: String(fields.contentType),
    title: String(fields.title),
    summary: asString(fields.summary),
    body: asString(fields.body),
    bodyFormat: String(fields.bodyFormat ?? 'markdown'),
    scriptureReferences: fields.scriptureReferences ?? [],
    reflectionQuestions: fields.reflectionQuestions ?? [],
    prayerPoints: fields.prayerPoints ?? [],
    verseText: asString(fields.verseText),
    bibleTranslation: asString(fields.bibleTranslation),
    speakerName: asString(fields.speakerName),
    sermonDate: asString(fields.sermonDate),
    authorLabel: asString(fields.authorLabel),
    estimatedReadMinutes: asNum(fields.estimatedReadMinutes),
    durationSeconds: asNum(fields.durationSeconds),
    coverMediaId: asString(fields.coverMediaId),
    textBackgroundId: asString(fields.textBackgroundId),
    categoryId: asString(fields.categoryId),
    seriesId: asString(fields.seriesId),
    organisationalUnitId: asString(fields.organisationalUnitId),
    authoringUnitId: asString(fields.authoringUnitId),
    eventId: asString(fields.eventId),
    venueId: asString(fields.venueId),
    editedAt: asString(fields.editedAt),
    shareEnabled: asBool(fields.shareEnabled, true),
    primaryLanguage: String(fields.primaryLanguage ?? 'en'),
    sourceKind: String(fields.sourceKind ?? 'native'),
    status: String(fields.status ?? 'draft'),
    showInHome: asBool(fields.showInHome, true),
    showInSpiritualGrowth: asBool(fields.showInSpiritualGrowth, true),
    reactionsEnabled: asBool(fields.reactionsEnabled, true),
    commentsEnabled: asBool(fields.commentsEnabled, true),
    repliesEnabled: asBool(fields.repliesEnabled, true),
    scheduledPublishAt: asString(fields.scheduledPublishAt),
    publishedAt: asString(fields.publishedAt),
    unpublishedAt: asString(fields.unpublishedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    audiences: audiences
      .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
      .map(toAudience),
    media: media
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
      .map(toMedia),
    translations: translations
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
      .map(toTranslation),
    ministryTags: ministryTags
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
      .map(toTag),
    versions: versions
      .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object')
      .map(toVersion),
  };
}

/** Map Twigga doc → drizzle-shaped content row (Date fields). */
export function contentRowFromDoc(doc: PastoralContentDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    contentType: doc.contentType,
    title: doc.title,
    summary: doc.summary,
    body: doc.body,
    bodyFormat: doc.bodyFormat,
    scriptureReferences: doc.scriptureReferences,
    reflectionQuestions: doc.reflectionQuestions,
    prayerPoints: doc.prayerPoints,
    verseText: doc.verseText,
    bibleTranslation: doc.bibleTranslation,
    speakerName: doc.speakerName,
    sermonDate: doc.sermonDate,
    authorLabel: doc.authorLabel,
    estimatedReadMinutes: doc.estimatedReadMinutes,
    durationSeconds: doc.durationSeconds,
    coverMediaId: doc.coverMediaId,
    textBackgroundId: doc.textBackgroundId,
    categoryId: doc.categoryId,
    seriesId: doc.seriesId,
    organisationalUnitId: doc.organisationalUnitId,
    authoringUnitId: doc.authoringUnitId,
    eventId: doc.eventId,
    venueId: doc.venueId,
    editedAt: doc.editedAt ? new Date(doc.editedAt) : null,
    shareEnabled: doc.shareEnabled,
    primaryLanguage: doc.primaryLanguage,
    sourceKind: doc.sourceKind,
    status: doc.status,
    showInHome: doc.showInHome,
    showInSpiritualGrowth: doc.showInSpiritualGrowth,
    reactionsEnabled: doc.reactionsEnabled,
    commentsEnabled: doc.commentsEnabled,
    repliesEnabled: doc.repliesEnabled,
    scheduledPublishAt: doc.scheduledPublishAt
      ? new Date(doc.scheduledPublishAt)
      : null,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    unpublishedAt: doc.unpublishedAt ? new Date(doc.unpublishedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export function audienceRowsFromDoc(doc: PastoralContentDoc) {
  return active(doc.audiences).map((a) => ({
    id: a.id,
    churchId: a.churchId,
    contentId: a.contentId,
    audienceType: a.audienceType,
    organisationalUnitId: a.organisationalUnitId,
    createdAt: new Date(a.createdAt),
    updatedAt: new Date(a.updatedAt),
    createdBy: a.createdBy,
    updatedBy: a.updatedBy,
    deletedAt: a.deletedAt ? new Date(a.deletedAt) : null,
  }));
}

export function mediaRowsFromDoc(doc: PastoralContentDoc) {
  return active(doc.media)
    .map((m) => ({
      id: m.id,
      churchId: m.churchId,
      contentId: m.contentId,
      mediaAssetId: m.mediaAssetId,
      role: m.role,
      sortOrder: m.sortOrder,
      altText: m.altText,
      aspect: m.aspect,
      focalX: m.focalX,
      focalY: m.focalY,
      posterMediaAssetId: m.posterMediaAssetId,
      externalProvider: m.externalProvider,
      externalUrl: m.externalUrl,
      externalId: m.externalId,
      createdAt: new Date(m.createdAt),
      updatedAt: new Date(m.updatedAt),
      createdBy: m.createdBy,
      updatedBy: m.updatedBy,
      deletedAt: m.deletedAt ? new Date(m.deletedAt) : null,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function translationRowsFromDoc(doc: PastoralContentDoc) {
  return active(doc.translations).map((t) => ({
    id: t.id,
    churchId: t.churchId,
    contentId: t.contentId,
    language: t.language,
    title: t.title,
    summary: t.summary,
    body: t.body,
    verseText: t.verseText,
    prayerPoints: t.prayerPoints,
    reflectionQuestions: t.reflectionQuestions,
    createdAt: new Date(t.createdAt),
    updatedAt: new Date(t.updatedAt),
    createdBy: t.createdBy,
    updatedBy: t.updatedBy,
    deletedAt: t.deletedAt ? new Date(t.deletedAt) : null,
  }));
}

export function ministryTagRowsFromDoc(doc: PastoralContentDoc) {
  return active(doc.ministryTags).map((t) => ({
    id: t.id,
    churchId: t.churchId,
    contentId: t.contentId,
    organisationalUnitId: t.organisationalUnitId,
    createdAt: new Date(t.createdAt),
    updatedAt: new Date(t.updatedAt),
    createdBy: t.createdBy,
    updatedBy: t.updatedBy,
    deletedAt: t.deletedAt ? new Date(t.deletedAt) : null,
  }));
}

export function versionRowsFromDoc(doc: PastoralContentDoc) {
  return active(doc.versions)
    .map((v) => ({
      id: v.id,
      churchId: v.churchId,
      contentId: v.contentId,
      versionNo: v.versionNo,
      snapshot: v.snapshot,
      createdAt: new Date(v.createdAt),
      updatedAt: new Date(v.updatedAt),
      createdBy: v.createdBy,
      updatedBy: v.updatedBy,
      deletedAt: v.deletedAt ? new Date(v.deletedAt) : null,
    }))
    .sort((a, b) => b.versionNo - a.versionNo);
}

async function save(ctx: Ctx, doc: PastoralContentDoc): Promise<void> {
  await twiggaSetDocument(path(ctx.churchId), doc.id, { ...doc });
  const { indexPastoralShareTwigga } = await import('./share-twigga');
  await indexPastoralShareTwigga(ctx.churchId, doc.id, doc);
}

export async function getPastoralContentTwigga(
  ctx: Ctx,
  id: string,
): Promise<PastoralContentDoc | null> {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toContentDoc(fields);
}

export async function insertPastoralContentTwigga(
  ctx: Ctx,
  body: CreatePastoralContentBody,
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const actor = ctx.actor.userAccountId;
  const audiencesInput =
    body.audiences && body.audiences.length > 0
      ? body.audiences
      : [{ audienceType: 'all_members' as const }];

  const audiences: PastoralAudienceDoc[] = audiencesInput.map((audience) => ({
    id: newId(),
    churchId: ctx.churchId,
    contentId: id,
    audienceType: audience.audienceType,
    organisationalUnitId: audience.organisationalUnitId ?? null,
    createdAt: now,
    updatedAt: now,
    createdBy: actor,
    updatedBy: actor,
    deletedAt: null,
  }));

  const media: PastoralMediaDoc[] = [];
  if (body.media?.length) {
    for (const [i, link] of body.media.entries()) {
      const resolved = resolveMediaLink(link, i);
      media.push({
        id: newId(),
        churchId: ctx.churchId,
        contentId: id,
        mediaAssetId: resolved.mediaAssetId,
        role: resolved.role,
        sortOrder: resolved.sortOrder,
        altText: resolved.altText,
        aspect: resolved.aspect,
        focalX: resolved.focalX,
        focalY: resolved.focalY,
        posterMediaAssetId: resolved.posterMediaAssetId,
        externalProvider: resolved.externalProvider,
        externalUrl: resolved.externalUrl,
        externalId: resolved.externalId,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
        deletedAt: null,
      });
    }
  }

  const translations: PastoralTranslationDoc[] = [];
  if (body.translations?.sw) {
    const sw = body.translations.sw;
    translations.push({
      id: newId(),
      churchId: ctx.churchId,
      contentId: id,
      language: 'sw',
      title: sw.title,
      summary: sw.summary ?? null,
      body: sw.body ?? null,
      verseText: sw.verseText ?? null,
      prayerPoints: sw.prayerPoints ?? [],
      reflectionQuestions: sw.reflectionQuestions ?? [],
      createdAt: now,
      updatedAt: now,
      createdBy: actor,
      updatedBy: actor,
      deletedAt: null,
    });
  }

  const ministryTags: PastoralMinistryTagDoc[] = (body.ministryTagIds ?? []).map(
    (unitId) => ({
      id: newId(),
      churchId: ctx.churchId,
      contentId: id,
      organisationalUnitId: unitId,
      createdAt: now,
      updatedAt: now,
      createdBy: actor,
      updatedBy: actor,
      deletedAt: null,
    }),
  );

  const doc: PastoralContentDoc = {
    id,
    churchId: ctx.churchId,
    contentType: body.contentType,
    title: body.title,
    summary: body.summary ?? null,
    body: body.body ?? null,
    bodyFormat: body.bodyFormat ?? 'markdown',
    scriptureReferences: body.scriptureReferences ?? [],
    reflectionQuestions: body.reflectionQuestions ?? [],
    prayerPoints: body.prayerPoints ?? [],
    verseText: body.verseText ?? null,
    bibleTranslation: body.bibleTranslation ?? null,
    speakerName: body.speakerName ?? null,
    sermonDate: body.sermonDate ?? null,
    authorLabel: body.authorLabel ?? null,
    estimatedReadMinutes: body.estimatedReadMinutes ?? null,
    durationSeconds: body.durationSeconds ?? null,
    coverMediaId: body.coverMediaId ?? null,
    textBackgroundId:
      body.coverMediaId || (body.media && body.media.length > 0)
        ? null
        : (body.textBackgroundId ?? null),
    categoryId: body.categoryId ?? null,
    seriesId: body.seriesId ?? null,
    organisationalUnitId:
      body.authoringUnitId !== undefined
        ? body.authoringUnitId
        : (body.organisationalUnitId ?? null),
    authoringUnitId:
      body.authoringUnitId !== undefined
        ? body.authoringUnitId
        : (body.organisationalUnitId ?? null),
    eventId: body.eventId ?? null,
    venueId: body.venueId ?? null,
    editedAt: null,
    shareEnabled: body.shareEnabled ?? true,
    primaryLanguage: body.primaryLanguage ?? 'en',
    sourceKind: body.sourceKind ?? 'native',
    status: 'draft',
    showInHome: body.showInHome ?? true,
    showInSpiritualGrowth: body.showInSpiritualGrowth ?? true,
    reactionsEnabled: body.reactionsEnabled ?? true,
    commentsEnabled: body.commentsEnabled ?? true,
    repliesEnabled: body.repliesEnabled ?? true,
    scheduledPublishAt: null,
    publishedAt: null,
    unpublishedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: actor,
    updatedBy: actor,
    deletedAt: null,
    audiences,
    media,
    translations,
    ministryTags,
    versions: [],
  };

  await save(ctx, doc);
  return id;
}

export async function listPastoralContentsTwigga(
  ctx: Ctx,
  query: ListPastoralContentsQuery,
): Promise<ReturnType<typeof contentRowFromDoc>[]> {
  const filters: Array<{ fieldPath: string; op: '=='; value: string }> = [];
  if (query.status?.length === 1) {
    filters.push({ fieldPath: 'status', op: '==', value: query.status[0]! });
  }
  if (query.contentType) {
    filters.push({
      fieldPath: 'contentType',
      op: '==',
      value: query.contentType,
    });
  }
  if (query.seriesId) {
    filters.push({ fieldPath: 'seriesId', op: '==', value: query.seriesId });
  }

  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters,
    limit: 500,
    orderBy: [{ fieldPath: 'updatedAt', direction: 'DESCENDING' }],
  });

  let docs = rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toContentDoc(r.fields);
    })
    .filter((d) => !d.deletedAt);

  if (query.status?.length) {
    const allowed = new Set<string>(query.status);
    docs = docs.filter((d) => allowed.has(d.status));
  }
  if (query.contentType) docs = docs.filter((d) => d.contentType === query.contentType);
  if (query.seriesId) docs = docs.filter((d) => d.seriesId === query.seriesId);
  if (query.authoringUnitId) {
    const unitId = query.authoringUnitId;
    docs = docs.filter(
      (d) =>
        d.authoringUnitId === unitId || d.organisationalUnitId === unitId,
    );
  }
  if (query.q) {
    const q = query.q.toLowerCase();
    docs = docs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        (d.summary ?? '').toLowerCase().includes(q),
    );
  }
  if (query.from || query.to) {
    const fromMs = query.from ? Date.parse(query.from) : null;
    const toMs = query.to ? Date.parse(query.to) : null;
    docs = docs.filter((d) => {
      const published = d.publishedAt ? Date.parse(d.publishedAt) : NaN;
      const scheduled = d.scheduledPublishAt
        ? Date.parse(d.scheduledPublishAt)
        : NaN;
      const inRange = (ms: number) => {
        if (Number.isNaN(ms)) return false;
        if (fromMs != null && ms < fromMs) return false;
        if (toMs != null && ms > toMs) return false;
        return true;
      };
      return inRange(published) || inRange(scheduled);
    });
  }

  docs.sort((a, b) => {
    const byUpdated = b.updatedAt.localeCompare(a.updatedAt);
    return byUpdated !== 0 ? byUpdated : b.id.localeCompare(a.id);
  });

  if (query.cursor) {
    try {
      const text = Buffer.from(query.cursor, 'base64url').toString('utf8');
      const sep = text.indexOf('\0');
      if (sep > 0) {
        const cursorAt = Date.parse(text.slice(0, sep));
        const cursorId = text.slice(sep + 1);
        docs = docs.filter((d) => {
          const at = Date.parse(d.updatedAt);
          return at < cursorAt || (at === cursorAt && d.id < cursorId);
        });
      }
    } catch {
      /* ignore bad cursor */
    }
  }

  return docs.slice(0, query.limit + 1).map(contentRowFromDoc);
}

export async function updatePastoralContentTwigga(
  ctx: Ctx,
  id: string,
  body: UpdatePastoralContentBody,
  options: { markLiveEdited?: boolean } = {},
): Promise<void> {
  const current = await getPastoralContentTwigga(ctx, id);
  if (!current) return;
  const now = new Date().toISOString();
  const actor = ctx.actor.userAccountId;
  const next: PastoralContentDoc = {
    ...current,
    updatedAt: now,
    updatedBy: actor,
  };

  const assign = <K extends keyof PastoralContentDoc>(
    key: K,
    value: PastoralContentDoc[K] | undefined,
  ) => {
    if (value !== undefined) next[key] = value;
  };

  assign('contentType', body.contentType);
  assign('title', body.title);
  assign('summary', body.summary);
  assign('body', body.body);
  assign('bodyFormat', body.bodyFormat);
  assign('scriptureReferences', body.scriptureReferences);
  assign('reflectionQuestions', body.reflectionQuestions);
  assign('prayerPoints', body.prayerPoints);
  assign('verseText', body.verseText);
  assign('bibleTranslation', body.bibleTranslation);
  assign('speakerName', body.speakerName);
  assign('sermonDate', body.sermonDate);
  assign('authorLabel', body.authorLabel);
  assign('estimatedReadMinutes', body.estimatedReadMinutes);
  assign('durationSeconds', body.durationSeconds);
  assign('coverMediaId', body.coverMediaId);
  assign('textBackgroundId', body.textBackgroundId);
  assign('categoryId', body.categoryId);
  assign('seriesId', body.seriesId);
  assign('organisationalUnitId', body.organisationalUnitId);
  assign('authoringUnitId', body.authoringUnitId);
  assign('eventId', body.eventId);
  assign('venueId', body.venueId);
  assign('shareEnabled', body.shareEnabled);
  assign('primaryLanguage', body.primaryLanguage);
  assign('sourceKind', body.sourceKind);
  assign('showInHome', body.showInHome);
  assign('showInSpiritualGrowth', body.showInSpiritualGrowth);
  assign('reactionsEnabled', body.reactionsEnabled);
  assign('commentsEnabled', body.commentsEnabled);
  assign('repliesEnabled', body.repliesEnabled);

  if (body.authoringUnitId !== undefined) {
    next.organisationalUnitId = body.authoringUnitId;
  }
  if (
    (body.coverMediaId !== undefined && body.coverMediaId) ||
    (body.media !== undefined && body.media.length > 0)
  ) {
    next.textBackgroundId = null;
  }
  if (options.markLiveEdited) {
    next.editedAt = now;
  }

  if (body.audiences) {
    next.audiences = [
      ...current.audiences.map((a) =>
        a.deletedAt
          ? a
          : { ...a, deletedAt: now, updatedAt: now, updatedBy: actor },
      ),
      ...body.audiences.map((audience) => ({
        id: newId(),
        churchId: ctx.churchId,
        contentId: id,
        audienceType: audience.audienceType,
        organisationalUnitId: audience.organisationalUnitId ?? null,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
        deletedAt: null,
      })),
    ];
  }

  if (body.media) {
    next.media = [
      ...current.media.map((m) =>
        m.deletedAt
          ? m
          : { ...m, deletedAt: now, updatedAt: now, updatedBy: actor },
      ),
      ...body.media.map((link, i) => {
        const resolved = resolveMediaLink(link, i);
        return {
          id: newId(),
          churchId: ctx.churchId,
          contentId: id,
          mediaAssetId: resolved.mediaAssetId,
          role: resolved.role,
          sortOrder: resolved.sortOrder,
          altText: resolved.altText,
          aspect: resolved.aspect,
          focalX: resolved.focalX,
          focalY: resolved.focalY,
          posterMediaAssetId: resolved.posterMediaAssetId,
          externalProvider: resolved.externalProvider,
          externalUrl: resolved.externalUrl,
          externalId: resolved.externalId,
          createdAt: now,
          updatedAt: now,
          createdBy: actor,
          updatedBy: actor,
          deletedAt: null,
        };
      }),
    ];
  }

  if (body.translations?.sw) {
    const sw = body.translations.sw;
    next.translations = [
      ...current.translations.map((t) =>
        t.deletedAt || t.language !== 'sw'
          ? t
          : { ...t, deletedAt: now, updatedAt: now, updatedBy: actor },
      ),
      {
        id: newId(),
        churchId: ctx.churchId,
        contentId: id,
        language: 'sw',
        title: sw.title,
        summary: sw.summary ?? null,
        body: sw.body ?? null,
        verseText: sw.verseText ?? null,
        prayerPoints: sw.prayerPoints ?? [],
        reflectionQuestions: sw.reflectionQuestions ?? [],
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
        deletedAt: null,
      },
    ];
  }

  if (body.ministryTagIds) {
    next.ministryTags = [
      ...current.ministryTags.map((t) =>
        t.deletedAt
          ? t
          : { ...t, deletedAt: now, updatedAt: now, updatedBy: actor },
      ),
      ...body.ministryTagIds.map((unitId) => ({
        id: newId(),
        churchId: ctx.churchId,
        contentId: id,
        organisationalUnitId: unitId,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
        deletedAt: null,
      })),
    ];
  }

  await save(ctx, next);
}

export async function softDeletePastoralContentTwigga(
  ctx: Ctx,
  id: string,
): Promise<boolean> {
  const current = await getPastoralContentTwigga(ctx, id);
  if (!current) return false;
  await save(ctx, {
    ...current,
    deletedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
  return true;
}

export async function setPastoralContentStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
  opts?: {
    publishedAt?: Date | null;
    scheduledPublishAt?: Date | null;
    unpublishedAt?: Date | null;
    editedAt?: Date | null;
  },
): Promise<void> {
  const current = await getPastoralContentTwigga(ctx, id);
  if (!current) return;
  const next: PastoralContentDoc = {
    ...current,
    status,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  };
  if (opts && 'publishedAt' in opts) {
    next.publishedAt = opts.publishedAt ? opts.publishedAt.toISOString() : null;
  }
  if (opts && 'scheduledPublishAt' in opts) {
    next.scheduledPublishAt = opts.scheduledPublishAt
      ? opts.scheduledPublishAt.toISOString()
      : null;
  }
  if (opts && 'unpublishedAt' in opts) {
    next.unpublishedAt = opts.unpublishedAt
      ? opts.unpublishedAt.toISOString()
      : null;
  }
  if (opts && 'editedAt' in opts) {
    next.editedAt = opts.editedAt ? opts.editedAt.toISOString() : null;
  }
  await save(ctx, next);
}

const TWIGGA_SCAN_LIMIT = 500;

/**
 * Twigga equality filters and orderBy are not reliable (queries still
 * return the first page). Always filter and sort in memory.
 */
export function selectPublishedPastoralDocs(
  docs: PastoralContentDoc[],
  opts: {
    showInHome?: boolean;
    showInSpiritualGrowth?: boolean;
  } = {},
): PastoralContentDoc[] {
  let next = docs.filter((d) => !d.deletedAt && d.status === 'published');
  if (opts.showInHome) next = next.filter((d) => d.showInHome);
  if (opts.showInSpiritualGrowth) {
    next = next.filter((d) => d.showInSpiritualGrowth);
  }
  next.sort((a, b) =>
    String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')),
  );
  return next;
}

export function isDueScheduledPastoral(
  doc: PastoralContentDoc,
  nowMs: number,
): boolean {
  if (doc.deletedAt) return false;
  if (doc.status !== 'scheduled') return false;
  if (!doc.scheduledPublishAt) return false;
  return Date.parse(doc.scheduledPublishAt) <= nowMs;
}

export async function listPublishedPastoralDocsTwigga(
  ctx: Ctx,
  opts: {
    showInHome?: boolean;
    showInSpiritualGrowth?: boolean;
    limit?: number;
  },
): Promise<PastoralContentDoc[]> {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'published' }],
    limit: TWIGGA_SCAN_LIMIT,
    orderBy: [{ fieldPath: 'publishedAt', direction: 'DESCENDING' }],
  });
  const docs = rows.map((r) => {
    assertTenantDoc(ctx, r.fields);
    return toContentDoc(r.fields);
  });
  return selectPublishedPastoralDocs(docs, opts);
}

export async function promoteDueScheduledPastoralTwigga(
  ctx: Ctx,
): Promise<ReturnType<typeof contentRowFromDoc>[]> {
  const now = new Date();
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'scheduled' }],
    limit: TWIGGA_SCAN_LIMIT,
  });
  const due: PastoralContentDoc[] = [];
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    const doc = toContentDoc(row.fields);
    if (!isDueScheduledPastoral(doc, now.getTime())) continue;
    const next: PastoralContentDoc = {
      ...doc,
      status: 'published',
      publishedAt: now.toISOString(),
      scheduledPublishAt: null,
      updatedAt: now.toISOString(),
    };
    await save(ctx, next);
    due.push(next);
  }
  return due.map(contentRowFromDoc);
}

export async function insertContentVersionTwigga(
  ctx: Ctx,
  contentId: string,
  snapshot: Record<string, unknown>,
): Promise<{ id: string; versionNo: number }> {
  const current = await getPastoralContentTwigga(ctx, contentId);
  if (!current) {
    throw validationFailed([
      {
        field: 'contentId',
        code: 'not_found',
        message: 'Pastoral content not found',
      },
    ]);
  }
  const versionNo =
    Math.max(0, ...active(current.versions).map((v) => v.versionNo)) + 1;
  const id = newId();
  const now = new Date().toISOString();
  const version: PastoralVersionDoc = {
    id,
    churchId: ctx.churchId,
    contentId,
    versionNo,
    snapshot,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await save(ctx, {
    ...current,
    versions: [...current.versions, version],
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
  });
  return { id, versionNo };
}

export async function getDocsByIdsTwigga(
  ctx: Ctx,
  ids: string[],
): Promise<PastoralContentDoc[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const docs = await mapWithConcurrency(unique, (id) =>
    getPastoralContentTwigga(ctx, id),
  );
  return docs.filter((d): d is PastoralContentDoc => Boolean(d));
}
