import {
  and,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  notExists,
  or,
} from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getEnv } from '@/platform/config/env';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { validationFailed } from '@/platform/errors';
import { participations } from '@/modules/ministries/db-schema';
import { updateMediaAsset } from '@/modules/media/repository';
import type {
  CreatePastoralContentBody,
  ListPastoralContentsQuery,
  UpdatePastoralContentBody,
} from './schemas';
import {
  pastoralContentAudiences,
  pastoralContentMedia,
  pastoralContentMinistryTags,
  pastoralContentTranslations,
  pastoralContentVersions,
  pastoralContents,
} from './db-schema';
import { parseYouTubeUrl } from './external-video';
import { toPastoralContentResponse } from './mappers';
import * as twigga from './repository-twigga';

type MediaLinkInput = NonNullable<CreatePastoralContentBody['media']>[number];

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

function resolveMediaLinkValues(link: MediaLinkInput, index: number) {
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

export async function insertPastoralContent(
  db: Db,
  ctx: Ctx,
  body: CreatePastoralContentBody,
) {
  if (useTwiggaDocs()) {
    const id = await twigga.insertPastoralContentTwigga(ctx, body);
    if (body.media?.length) {
      for (const [i, link] of body.media.entries()) {
        const resolved = resolveMediaLinkValues(link, i);
        if (resolved.mediaAssetId && resolved.durationSeconds != null) {
          await updateMediaAsset(db, ctx, resolved.mediaAssetId, {
            durationSeconds: resolved.durationSeconds,
          });
        }
      }
    }
    return id;
  }
  const id = newId();
  await db.insert(pastoralContents).values({
    id,
    churchId: ctx.churchId,
    contentType: body.contentType,
    title: body.title,
    summary: body.summary,
    body: body.body,
    bodyFormat: body.bodyFormat ?? 'markdown',
    scriptureReferences: body.scriptureReferences ?? [],
    reflectionQuestions: body.reflectionQuestions ?? [],
    prayerPoints: body.prayerPoints ?? [],
    verseText: body.verseText,
    bibleTranslation: body.bibleTranslation,
    speakerName: body.speakerName,
    sermonDate: body.sermonDate,
    authorLabel: body.authorLabel,
    estimatedReadMinutes: body.estimatedReadMinutes,
    durationSeconds: body.durationSeconds,
    coverMediaId: body.coverMediaId,
    textBackgroundId:
      body.coverMediaId || (body.media && body.media.length > 0)
        ? null
        : (body.textBackgroundId ?? null),
    categoryId: body.categoryId,
    seriesId: body.seriesId,
    organisationalUnitId:
      body.authoringUnitId !== undefined
        ? body.authoringUnitId
        : body.organisationalUnitId,
    authoringUnitId:
      body.authoringUnitId !== undefined
        ? body.authoringUnitId
        : (body.organisationalUnitId ?? null),
    eventId: body.eventId ?? null,
    venueId: body.venueId ?? null,
    shareEnabled: body.shareEnabled ?? true,
    primaryLanguage: body.primaryLanguage ?? 'en',
    sourceKind: body.sourceKind ?? 'native',
    status: 'draft',
    showInHome: body.showInHome ?? true,
    showInSpiritualGrowth: body.showInSpiritualGrowth ?? true,
    reactionsEnabled: body.reactionsEnabled ?? true,
    commentsEnabled: body.commentsEnabled ?? true,
    repliesEnabled: body.repliesEnabled ?? true,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });

  const audiences =
    body.audiences && body.audiences.length > 0
      ? body.audiences
      : [{ audienceType: 'all_members' as const }];

  for (const audience of audiences) {
    await db.insert(pastoralContentAudiences).values({
      id: newId(),
      churchId: ctx.churchId,
      contentId: id,
      audienceType: audience.audienceType,
      organisationalUnitId: audience.organisationalUnitId,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }

  if (body.media?.length) {
    for (const [i, link] of body.media.entries()) {
      const resolved = resolveMediaLinkValues(link, i);
      await db.insert(pastoralContentMedia).values({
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
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
      });
      if (resolved.mediaAssetId && resolved.durationSeconds != null) {
        await updateMediaAsset(db, ctx, resolved.mediaAssetId, {
          durationSeconds: resolved.durationSeconds,
        });
      }
    }
  }

  await syncComposerExtras(db, ctx, id, body);

  return id;
}

async function syncComposerExtras(
  db: Db,
  ctx: Ctx,
  contentId: string,
  body: CreatePastoralContentBody | UpdatePastoralContentBody,
) {
  if (body.translations?.sw) {
    const sw = body.translations.sw;
    await db
      .update(pastoralContentTranslations)
      .set({
        deletedAt: new Date(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(pastoralContentTranslations.contentId, contentId),
          eq(pastoralContentTranslations.churchId, ctx.churchId),
          eq(pastoralContentTranslations.language, 'sw'),
          isNull(pastoralContentTranslations.deletedAt),
        ),
      );
    await db.insert(pastoralContentTranslations).values({
      id: newId(),
      churchId: ctx.churchId,
      contentId,
      language: 'sw',
      title: sw.title,
      summary: sw.summary,
      body: sw.body,
      verseText: sw.verseText,
      prayerPoints: sw.prayerPoints ?? [],
      reflectionQuestions: sw.reflectionQuestions ?? [],
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }

  if (body.ministryTagIds) {
    await db
      .update(pastoralContentMinistryTags)
      .set({
        deletedAt: new Date(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(pastoralContentMinistryTags.contentId, contentId),
          eq(pastoralContentMinistryTags.churchId, ctx.churchId),
          isNull(pastoralContentMinistryTags.deletedAt),
        ),
      );
    for (const unitId of body.ministryTagIds) {
      await db.insert(pastoralContentMinistryTags).values({
        id: newId(),
        churchId: ctx.churchId,
        contentId,
        organisationalUnitId: unitId,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
      });
    }
  }
}

export async function getPastoralContent(db: Db, ctx: Ctx, id: string) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, id);
    return doc ? twigga.contentRowFromDoc(doc) : null;
  }
  const [row] = await db
    .select()
    .from(pastoralContents)
    .where(
      and(
        eq(pastoralContents.id, id),
        eq(pastoralContents.churchId, ctx.churchId),
        isNull(pastoralContents.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listPastoralContentAudiences(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.audienceRowsFromDoc(doc) : [];
  }
  return db
    .select()
    .from(pastoralContentAudiences)
    .where(
      and(
        eq(pastoralContentAudiences.contentId, contentId),
        eq(pastoralContentAudiences.churchId, ctx.churchId),
        isNull(pastoralContentAudiences.deletedAt),
      ),
    );
}

export async function listPastoralContentMedia(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.mediaRowsFromDoc(doc) : [];
  }
  return db
    .select()
    .from(pastoralContentMedia)
    .where(
      and(
        eq(pastoralContentMedia.contentId, contentId),
        eq(pastoralContentMedia.churchId, ctx.churchId),
        isNull(pastoralContentMedia.deletedAt),
      ),
    );
}

function decodeListCursor(
  raw: string | undefined,
): { updatedAt: Date; id: string } | null {
  if (!raw) return null;
  try {
    const text = Buffer.from(raw, 'base64url').toString('utf8');
    const sep = text.indexOf('\0');
    if (sep <= 0) return null;
    const at = text.slice(0, sep);
    const id = text.slice(sep + 1);
    if (!id) return null;
    const updatedAt = new Date(at);
    if (Number.isNaN(updatedAt.getTime())) return null;
    return { updatedAt, id };
  } catch {
    return null;
  }
}

export function encodeListCursor(row: {
  updatedAt: Date;
  id: string;
}): string {
  return Buffer.from(
    `${row.updatedAt.toISOString()}\0${row.id}`,
    'utf8',
  ).toString('base64url');
}

export async function listPastoralContents(
  db: Db,
  ctx: Ctx,
  query: ListPastoralContentsQuery,
) {
  if (useTwiggaDocs()) {
    return twigga.listPastoralContentsTwigga(ctx, query);
  }
  const conditions = [
    eq(pastoralContents.churchId, ctx.churchId),
    isNull(pastoralContents.deletedAt),
  ];
  if (query.status && query.status.length > 0) {
    conditions.push(inArray(pastoralContents.status, query.status));
  }
  if (query.contentType) {
    conditions.push(eq(pastoralContents.contentType, query.contentType));
  }
  if (query.seriesId) {
    conditions.push(eq(pastoralContents.seriesId, query.seriesId));
  }
  if (query.authoringUnitId) {
    conditions.push(
      or(
        eq(pastoralContents.authoringUnitId, query.authoringUnitId),
        eq(pastoralContents.organisationalUnitId, query.authoringUnitId),
      )!,
    );
  }
  if (query.q) {
    const pattern = `%${query.q.replace(/[%_]/g, '\\$&')}%`;
    conditions.push(
      or(
        ilike(pastoralContents.title, pattern),
        ilike(pastoralContents.summary, pattern),
      )!,
    );
  }
  if (query.from || query.to) {
    const fromDate = query.from ? new Date(query.from) : null;
    const toDate = query.to ? new Date(query.to) : null;
    const publishedParts = [];
    const scheduledParts = [];
    if (fromDate) {
      publishedParts.push(gte(pastoralContents.publishedAt, fromDate));
      scheduledParts.push(gte(pastoralContents.scheduledPublishAt, fromDate));
    }
    if (toDate) {
      publishedParts.push(lte(pastoralContents.publishedAt, toDate));
      scheduledParts.push(lte(pastoralContents.scheduledPublishAt, toDate));
    }
    conditions.push(
      or(and(...publishedParts), and(...scheduledParts))!,
    );
  }

  const cursor = decodeListCursor(query.cursor);
  if (cursor) {
    conditions.push(
      or(
        lt(pastoralContents.updatedAt, cursor.updatedAt),
        and(
          eq(pastoralContents.updatedAt, cursor.updatedAt),
          lt(pastoralContents.id, cursor.id),
        ),
      )!,
    );
  }

  return db
    .select()
    .from(pastoralContents)
    .where(and(...conditions))
    .orderBy(desc(pastoralContents.updatedAt), desc(pastoralContents.id))
    .limit(query.limit + 1);
}

export async function listAudiencesForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  if (useTwiggaDocs()) {
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.audienceRowsFromDoc(d));
  }
  return db
    .select()
    .from(pastoralContentAudiences)
    .where(
      and(
        eq(pastoralContentAudiences.churchId, ctx.churchId),
        inArray(pastoralContentAudiences.contentId, contentIds),
        isNull(pastoralContentAudiences.deletedAt),
      ),
    );
}

export async function listMediaForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  if (useTwiggaDocs()) {
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.mediaRowsFromDoc(d));
  }
  return db
    .select()
    .from(pastoralContentMedia)
    .where(
      and(
        eq(pastoralContentMedia.churchId, ctx.churchId),
        inArray(pastoralContentMedia.contentId, contentIds),
        isNull(pastoralContentMedia.deletedAt),
      ),
    );
}

export async function listTranslationsForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  if (useTwiggaDocs()) {
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.translationRowsFromDoc(d));
  }
  return db
    .select()
    .from(pastoralContentTranslations)
    .where(
      and(
        eq(pastoralContentTranslations.churchId, ctx.churchId),
        inArray(pastoralContentTranslations.contentId, contentIds),
        isNull(pastoralContentTranslations.deletedAt),
      ),
    );
}

export async function listMinistryTagsForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  if (useTwiggaDocs()) {
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.ministryTagRowsFromDoc(d));
  }
  return db
    .select()
    .from(pastoralContentMinistryTags)
    .where(
      and(
        eq(pastoralContentMinistryTags.churchId, ctx.churchId),
        inArray(pastoralContentMinistryTags.contentId, contentIds),
        isNull(pastoralContentMinistryTags.deletedAt),
      ),
    );
}

export async function getContentVersionByNo(
  db: Db,
  ctx: Ctx,
  contentId: string,
  versionNo: number,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return null;
    return (
      twigga
        .versionRowsFromDoc(doc)
        .find((v) => v.versionNo === versionNo) ?? null
    );
  }
  const [row] = await db
    .select()
    .from(pastoralContentVersions)
    .where(
      and(
        eq(pastoralContentVersions.contentId, contentId),
        eq(pastoralContentVersions.churchId, ctx.churchId),
        eq(pastoralContentVersions.versionNo, versionNo),
        isNull(pastoralContentVersions.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function updatePastoralContent(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdatePastoralContentBody,
  options: { markLiveEdited?: boolean } = {},
) {
  if (useTwiggaDocs()) {
    await twigga.updatePastoralContentTwigga(ctx, id, body, options);
    if (body.media) {
      for (const [i, link] of body.media.entries()) {
        const resolved = resolveMediaLinkValues(link, i);
        if (resolved.mediaAssetId && resolved.durationSeconds != null) {
          await updateMediaAsset(db, ctx, resolved.mediaAssetId, {
            durationSeconds: resolved.durationSeconds,
          });
        }
      }
    }
    return;
  }
  const patch: Partial<typeof pastoralContents.$inferInsert> = {
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date(),
  };
  if (body.contentType !== undefined) patch.contentType = body.contentType;
  if (body.title !== undefined) patch.title = body.title;
  if (body.summary !== undefined) patch.summary = body.summary;
  if (body.body !== undefined) patch.body = body.body;
  if (body.bodyFormat !== undefined) patch.bodyFormat = body.bodyFormat;
  if (body.scriptureReferences !== undefined) {
    patch.scriptureReferences = body.scriptureReferences;
  }
  if (body.reflectionQuestions !== undefined) {
    patch.reflectionQuestions = body.reflectionQuestions;
  }
  if (body.prayerPoints !== undefined) patch.prayerPoints = body.prayerPoints;
  if (body.verseText !== undefined) patch.verseText = body.verseText;
  if (body.bibleTranslation !== undefined) {
    patch.bibleTranslation = body.bibleTranslation;
  }
  if (body.speakerName !== undefined) patch.speakerName = body.speakerName;
  if (body.sermonDate !== undefined) patch.sermonDate = body.sermonDate;
  if (body.authorLabel !== undefined) patch.authorLabel = body.authorLabel;
  if (body.estimatedReadMinutes !== undefined) {
    patch.estimatedReadMinutes = body.estimatedReadMinutes;
  }
  if (body.durationSeconds !== undefined) {
    patch.durationSeconds = body.durationSeconds;
  }
  if (body.coverMediaId !== undefined) patch.coverMediaId = body.coverMediaId;
  if (body.textBackgroundId !== undefined) {
    patch.textBackgroundId = body.textBackgroundId;
  }
  // Media wins: clear text background when cover/media is attached.
  if (
    (body.coverMediaId !== undefined && body.coverMediaId) ||
    (body.media !== undefined && body.media.length > 0)
  ) {
    patch.textBackgroundId = null;
  }
  if (body.categoryId !== undefined) patch.categoryId = body.categoryId;
  if (body.seriesId !== undefined) patch.seriesId = body.seriesId;
  if (body.organisationalUnitId !== undefined) {
    patch.organisationalUnitId = body.organisationalUnitId;
  }
  if (body.authoringUnitId !== undefined) {
    patch.authoringUnitId = body.authoringUnitId;
    patch.organisationalUnitId = body.authoringUnitId;
  }
  if (body.eventId !== undefined) patch.eventId = body.eventId;
  if (body.venueId !== undefined) patch.venueId = body.venueId;
  if (body.shareEnabled !== undefined) patch.shareEnabled = body.shareEnabled;
  if (body.primaryLanguage !== undefined) {
    patch.primaryLanguage = body.primaryLanguage;
  }
  if (body.sourceKind !== undefined) patch.sourceKind = body.sourceKind;
  if (body.showInHome !== undefined) patch.showInHome = body.showInHome;
  if (body.showInSpiritualGrowth !== undefined) {
    patch.showInSpiritualGrowth = body.showInSpiritualGrowth;
  }
  if (body.reactionsEnabled !== undefined) {
    patch.reactionsEnabled = body.reactionsEnabled;
  }
  if (body.commentsEnabled !== undefined) {
    patch.commentsEnabled = body.commentsEnabled;
  }
  if (body.repliesEnabled !== undefined) {
    patch.repliesEnabled = body.repliesEnabled;
  }
  // Only publishers' live edits stamp editedAt (member "Edited" label).
  if (options.markLiveEdited) {
    patch.editedAt = new Date();
  }

  await db
    .update(pastoralContents)
    .set(patch)
    .where(
      and(
        eq(pastoralContents.id, id),
        eq(pastoralContents.churchId, ctx.churchId),
        isNull(pastoralContents.deletedAt),
      ),
    );

  if (body.audiences) {
    await db
      .update(pastoralContentAudiences)
      .set({
        deletedAt: new Date(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(pastoralContentAudiences.contentId, id),
          eq(pastoralContentAudiences.churchId, ctx.churchId),
          isNull(pastoralContentAudiences.deletedAt),
        ),
      );
    for (const audience of body.audiences) {
      await db.insert(pastoralContentAudiences).values({
        id: newId(),
        churchId: ctx.churchId,
        contentId: id,
        audienceType: audience.audienceType,
        organisationalUnitId: audience.organisationalUnitId,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
      });
    }
  }

  if (body.media) {
    await db
      .update(pastoralContentMedia)
      .set({
        deletedAt: new Date(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(pastoralContentMedia.contentId, id),
          eq(pastoralContentMedia.churchId, ctx.churchId),
          isNull(pastoralContentMedia.deletedAt),
        ),
      );
    for (const [i, link] of body.media.entries()) {
      const resolved = resolveMediaLinkValues(link, i);
      await db.insert(pastoralContentMedia).values({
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
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
      });
      if (resolved.mediaAssetId && resolved.durationSeconds != null) {
        await updateMediaAsset(db, ctx, resolved.mediaAssetId, {
          durationSeconds: resolved.durationSeconds,
        });
      }
    }
  }

  await syncComposerExtras(db, ctx, id, body);
}

export async function softDeletePastoralContent(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<boolean> {
  if (useTwiggaDocs()) {
    return twigga.softDeletePastoralContentTwigga(ctx, id);
  }
  const updated = await db
    .update(pastoralContents)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pastoralContents.id, id),
        eq(pastoralContents.churchId, ctx.churchId),
        isNull(pastoralContents.deletedAt),
      ),
    )
    .returning();
  return updated.length > 0;
}

export async function setPastoralContentStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
  opts?: {
    publishedAt?: Date | null;
    scheduledPublishAt?: Date | null;
    unpublishedAt?: Date | null;
    editedAt?: Date | null;
  },
) {
  if (useTwiggaDocs()) {
    await twigga.setPastoralContentStatusTwigga(ctx, id, status, opts);
    return;
  }
  await db
    .update(pastoralContents)
    .set({
      status,
      ...(opts && 'publishedAt' in opts ? { publishedAt: opts.publishedAt } : {}),
      ...(opts && 'scheduledPublishAt' in opts
        ? { scheduledPublishAt: opts.scheduledPublishAt }
        : {}),
      ...(opts && 'unpublishedAt' in opts
        ? { unpublishedAt: opts.unpublishedAt }
        : {}),
      ...(opts && 'editedAt' in opts ? { editedAt: opts.editedAt } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pastoralContents.id, id),
        eq(pastoralContents.churchId, ctx.churchId),
        isNull(pastoralContents.deletedAt),
      ),
    );
}

export async function publishPastoralContentRow(db: Db, ctx: Ctx, id: string) {
  await setPastoralContentStatus(db, ctx, id, 'published', {
    publishedAt: new Date(),
    scheduledPublishAt: null,
    unpublishedAt: null,
    editedAt: null,
  });
}

/** Promote due scheduled rows to published (member-facing reads). */
export async function promoteDueScheduledPastoral(db: Db, ctx: Ctx) {
  if (useTwiggaDocs()) {
    return twigga.promoteDueScheduledPastoralTwigga(ctx);
  }
  const now = new Date();
  const due = await db
    .select()
    .from(pastoralContents)
    .where(
      and(
        eq(pastoralContents.churchId, ctx.churchId),
        eq(pastoralContents.status, 'scheduled'),
        isNull(pastoralContents.deletedAt),
        lte(pastoralContents.scheduledPublishAt, now),
      ),
    );
  if (due.length === 0) return [] as (typeof pastoralContents.$inferSelect)[];

  await db
    .update(pastoralContents)
    .set({
      status: 'published',
      publishedAt: now,
      scheduledPublishAt: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(pastoralContents.churchId, ctx.churchId),
        eq(pastoralContents.status, 'scheduled'),
        isNull(pastoralContents.deletedAt),
        lte(pastoralContents.scheduledPublishAt, now),
      ),
    );
  return due.map((row) => ({
    ...row,
    status: 'published',
    publishedAt: now,
    scheduledPublishAt: null,
  }));
}

/** Pure audience check shared by list + single-content visibility. */
export function isAudienceVisibleToMember(
  audiences: Array<{
    audienceType: string;
    organisationalUnitId: string | null;
  }>,
  unitIdSet: Set<string>,
): boolean {
  if (audiences.length === 0) return true;
  return audiences.some(
    (a) =>
      a.audienceType === 'all_members' ||
      (a.audienceType === 'organisational_unit' &&
        a.organisationalUnitId != null &&
        unitIdSet.has(a.organisationalUnitId)),
  );
}

/**
 * Published pastoral content for Home / Spiritual Growth, filtered by
 * showIn* flags and audience (all_members, member units, or no audience rows).
 */
export async function listPublishedPastoralForMember(
  db: Db,
  ctx: Ctx,
  personId: string,
  opts: {
    showInHome?: boolean;
    showInSpiritualGrowth?: boolean;
    limit?: number;
  } = {},
) {
  const unitRows = await db
    .select({ organisationalUnitId: participations.organisationalUnitId })
    .from(participations)
    .where(
      and(
        eq(participations.churchId, ctx.churchId),
        eq(participations.personId, personId),
        eq(participations.status, 'active'),
        isNull(participations.deletedAt),
      ),
    );
  const unitIdSet = new Set(unitRows.map((r) => r.organisationalUnitId));

  if (useTwiggaDocs()) {
    const docs = await twigga.listPublishedPastoralDocsTwigga(ctx, opts);
    const visible = docs.filter((doc) =>
      isAudienceVisibleToMember(
        twigga.audienceRowsFromDoc(doc).map((a) => ({
          audienceType: a.audienceType,
          organisationalUnitId: a.organisationalUnitId,
        })),
        unitIdSet,
      ),
    );
    return visible
      .slice(0, opts.limit ?? 50)
      .map((d) => twigga.contentRowFromDoc(d));
  }

  const conditions = [
    eq(pastoralContents.churchId, ctx.churchId),
    eq(pastoralContents.status, 'published'),
    isNull(pastoralContents.deletedAt),
  ];
  if (opts.showInHome) {
    conditions.push(eq(pastoralContents.showInHome, true));
  }
  if (opts.showInSpiritualGrowth) {
    conditions.push(eq(pastoralContents.showInSpiritualGrowth, true));
  }

  const rows = await db
    .select()
    .from(pastoralContents)
    .where(and(...conditions))
    .orderBy(desc(pastoralContents.publishedAt), desc(pastoralContents.createdAt))
    .limit(Math.max((opts.limit ?? 50) * 3, 50));

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const audienceRows = await db
    .select()
    .from(pastoralContentAudiences)
    .where(
      and(
        eq(pastoralContentAudiences.churchId, ctx.churchId),
        inArray(pastoralContentAudiences.contentId, ids),
        isNull(pastoralContentAudiences.deletedAt),
      ),
    );

  const audiencesByContent = new Map<string, typeof audienceRows>();
  for (const a of audienceRows) {
    const list = audiencesByContent.get(a.contentId) ?? [];
    list.push(a);
    audiencesByContent.set(a.contentId, list);
  }

  const visible = rows.filter((row) =>
    isAudienceVisibleToMember(audiencesByContent.get(row.id) ?? [], unitIdSet),
  );

  return visible.slice(0, opts.limit ?? 50);
}

/**
 * True when published pastoral content is visible to a member via audience rules.
 * Single-content check (does not depend on the newest-N list).
 */
export async function isPastoralVisibleToMember(
  db: Db,
  ctx: Ctx,
  personId: string,
  contentId: string,
): Promise<boolean> {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc || doc.status !== 'published') return false;
    const unitRows = await db
      .select({ organisationalUnitId: participations.organisationalUnitId })
      .from(participations)
      .where(
        and(
          eq(participations.churchId, ctx.churchId),
          eq(participations.personId, personId),
          eq(participations.status, 'active'),
          isNull(participations.deletedAt),
        ),
      );
    const unitIdSet = new Set(unitRows.map((r) => r.organisationalUnitId));
    return isAudienceVisibleToMember(
      twigga.audienceRowsFromDoc(doc).map((a) => ({
        audienceType: a.audienceType,
        organisationalUnitId: a.organisationalUnitId,
      })),
      unitIdSet,
    );
  }
  const audienceOpen = notExists(
    db
      .select({ id: pastoralContentAudiences.id })
      .from(pastoralContentAudiences)
      .where(
        and(
          eq(pastoralContentAudiences.churchId, ctx.churchId),
          eq(pastoralContentAudiences.contentId, pastoralContents.id),
          isNull(pastoralContentAudiences.deletedAt),
        ),
      ),
  );

  const allMembersAudience = exists(
    db
      .select({ id: pastoralContentAudiences.id })
      .from(pastoralContentAudiences)
      .where(
        and(
          eq(pastoralContentAudiences.churchId, ctx.churchId),
          eq(pastoralContentAudiences.contentId, pastoralContents.id),
          eq(pastoralContentAudiences.audienceType, 'all_members'),
          isNull(pastoralContentAudiences.deletedAt),
        ),
      ),
  );

  const unitAudience = exists(
    db
      .select({ id: pastoralContentAudiences.id })
      .from(pastoralContentAudiences)
      .innerJoin(
        participations,
        and(
          eq(participations.organisationalUnitId, pastoralContentAudiences.organisationalUnitId),
          eq(participations.churchId, ctx.churchId),
          eq(participations.personId, personId),
          eq(participations.status, 'active'),
          isNull(participations.deletedAt),
        ),
      )
      .where(
        and(
          eq(pastoralContentAudiences.churchId, ctx.churchId),
          eq(pastoralContentAudiences.contentId, pastoralContents.id),
          eq(pastoralContentAudiences.audienceType, 'organisational_unit'),
          isNull(pastoralContentAudiences.deletedAt),
        ),
      ),
  );

  const [row] = await db
    .select({ id: pastoralContents.id })
    .from(pastoralContents)
    .where(
      and(
        eq(pastoralContents.churchId, ctx.churchId),
        eq(pastoralContents.id, contentId),
        eq(pastoralContents.status, 'published'),
        isNull(pastoralContents.deletedAt),
        or(audienceOpen, allMembersAudience, unitAudience),
      ),
    )
    .limit(1);

  return Boolean(row);
}

export async function schedulePastoralContentRow(
  db: Db,
  ctx: Ctx,
  id: string,
  scheduledPublishAt: Date,
) {
  await setPastoralContentStatus(db, ctx, id, 'scheduled', {
    scheduledPublishAt,
    publishedAt: null,
    unpublishedAt: null,
  });
}

export async function nextVersionNo(db: Db, ctx: Ctx, contentId: string) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return 1;
    const max = Math.max(
      0,
      ...twigga.versionRowsFromDoc(doc).map((v) => v.versionNo),
    );
    return max + 1;
  }
  const rows = await db
    .select({ versionNo: pastoralContentVersions.versionNo })
    .from(pastoralContentVersions)
    .where(
      and(
        eq(pastoralContentVersions.contentId, contentId),
        eq(pastoralContentVersions.churchId, ctx.churchId),
        isNull(pastoralContentVersions.deletedAt),
      ),
    )
    .orderBy(desc(pastoralContentVersions.versionNo))
    .limit(1);
  return (rows[0]?.versionNo ?? 0) + 1;
}

export async function insertContentVersion(
  db: Db,
  ctx: Ctx,
  contentId: string,
  snapshot: Record<string, unknown>,
) {
  if (useTwiggaDocs()) {
    return twigga.insertContentVersionTwigga(ctx, contentId, snapshot);
  }
  const versionNo = await nextVersionNo(db, ctx, contentId);
  const id = newId();
  await db.insert(pastoralContentVersions).values({
    id,
    churchId: ctx.churchId,
    contentId,
    versionNo,
    snapshot,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return { id, versionNo };
}

export async function listContentVersions(db: Db, ctx: Ctx, contentId: string) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.versionRowsFromDoc(doc).slice(0, 50) : [];
  }
  return db
    .select()
    .from(pastoralContentVersions)
    .where(
      and(
        eq(pastoralContentVersions.contentId, contentId),
        eq(pastoralContentVersions.churchId, ctx.churchId),
        isNull(pastoralContentVersions.deletedAt),
      ),
    )
    .orderBy(desc(pastoralContentVersions.versionNo))
    .limit(50);
}

export async function getContentVersion(
  db: Db,
  ctx: Ctx,
  contentId: string,
  versionId: string,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return null;
    return (
      twigga.versionRowsFromDoc(doc).find((v) => v.id === versionId) ?? null
    );
  }
  const [row] = await db
    .select()
    .from(pastoralContentVersions)
    .where(
      and(
        eq(pastoralContentVersions.id, versionId),
        eq(pastoralContentVersions.contentId, contentId),
        eq(pastoralContentVersions.churchId, ctx.churchId),
        isNull(pastoralContentVersions.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listPastoralContentTranslations(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.translationRowsFromDoc(doc) : [];
  }
  return db
    .select()
    .from(pastoralContentTranslations)
    .where(
      and(
        eq(pastoralContentTranslations.contentId, contentId),
        eq(pastoralContentTranslations.churchId, ctx.churchId),
        isNull(pastoralContentTranslations.deletedAt),
      ),
    );
}

export async function listPastoralContentMinistryTags(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  if (useTwiggaDocs()) {
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.ministryTagRowsFromDoc(doc) : [];
  }
  return db
    .select()
    .from(pastoralContentMinistryTags)
    .where(
      and(
        eq(pastoralContentMinistryTags.contentId, contentId),
        eq(pastoralContentMinistryTags.churchId, ctx.churchId),
        isNull(pastoralContentMinistryTags.deletedAt),
      ),
    );
}

export function snapshotFromContent(
  row: typeof pastoralContents.$inferSelect,
  audiences: Array<typeof pastoralContentAudiences.$inferSelect> = [],
  media: Array<typeof pastoralContentMedia.$inferSelect> = [],
  extras: {
    translations?: Array<typeof pastoralContentTranslations.$inferSelect>;
    ministryTags?: Array<typeof pastoralContentMinistryTags.$inferSelect>;
  } = {},
) {
  return toPastoralContentResponse(
    row,
    audiences,
    media,
    extras,
  ) as unknown as Record<string, unknown>;
}
