import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { forbidden, notFound } from '@/platform/errors';
import {
  memberSpiritualBookmarks,
  memberSpiritualProgress,
  memberSpiritualReflections,
  pastoralContents,
} from './db-schema';
import { getContentEngagement } from './engagement';
import { toPastoralContentResponse } from './mappers';
import * as repo from './repository';

export const upsertProgressBodySchema = z
  .object({
    status: z.enum(['started', 'in_progress', 'completed']).optional(),
    positionSeconds: z.number().int().min(0).max(86_400).optional(),
    lastMediaAssetId: z.guid().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpsertProgressBody = z.infer<typeof upsertProgressBodySchema>;

export const upsertReflectionBodySchema = z
  .object({
    body: z.string().trim().min(1).max(10_000),
  })
  .strict();
export type UpsertReflectionBody = z.infer<typeof upsertReflectionBodySchema>;

function requirePersonId(ctx: Ctx): string {
  if (!ctx.actor.personId) throw forbidden();
  return ctx.actor.personId;
}

async function assertContentVisible(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row || row.status !== 'published') throw notFound();
  const visible = await repo.isPastoralVisibleToMember(
    db,
    ctx,
    personId,
    contentId,
  );
  if (!visible) throw notFound();
  return row;
}

export async function getMemberContentActivity(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  const db = getDb();

  const [bookmark] = await db
    .select()
    .from(memberSpiritualBookmarks)
    .where(
      and(
        eq(memberSpiritualBookmarks.churchId, ctx.churchId),
        eq(memberSpiritualBookmarks.personId, personId),
        eq(memberSpiritualBookmarks.contentId, contentId),
        isNull(memberSpiritualBookmarks.deletedAt),
      ),
    )
    .limit(1);

  const [progress] = await db
    .select()
    .from(memberSpiritualProgress)
    .where(
      and(
        eq(memberSpiritualProgress.churchId, ctx.churchId),
        eq(memberSpiritualProgress.personId, personId),
        eq(memberSpiritualProgress.contentId, contentId),
        isNull(memberSpiritualProgress.deletedAt),
      ),
    )
    .limit(1);

  const [reflection] = await db
    .select()
    .from(memberSpiritualReflections)
    .where(
      and(
        eq(memberSpiritualReflections.churchId, ctx.churchId),
        eq(memberSpiritualReflections.personId, personId),
        eq(memberSpiritualReflections.contentId, contentId),
        isNull(memberSpiritualReflections.deletedAt),
      ),
    )
    .limit(1);

  return {
    bookmarked: Boolean(bookmark),
    progress: progress
      ? {
          status: progress.status,
          positionSeconds: progress.positionSeconds,
          lastMediaAssetId: progress.lastMediaAssetId,
          completedAt: progress.completedAt?.toISOString() ?? null,
          updatedAt: progress.updatedAt.toISOString(),
        }
      : null,
    reflection: reflection
      ? {
          body: reflection.body,
          updatedAt: reflection.updatedAt.toISOString(),
        }
      : null,
  };
}

export async function addBookmark(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  const db = getDb();
  const existing = await db
    .select()
    .from(memberSpiritualBookmarks)
    .where(
      and(
        eq(memberSpiritualBookmarks.churchId, ctx.churchId),
        eq(memberSpiritualBookmarks.personId, personId),
        eq(memberSpiritualBookmarks.contentId, contentId),
        isNull(memberSpiritualBookmarks.deletedAt),
      ),
    )
    .limit(1);
  if (existing[0]) return { bookmarked: true };

  await db.insert(memberSpiritualBookmarks).values({
    id: newId(),
    churchId: ctx.churchId,
    personId,
    contentId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return { bookmarked: true };
}

export async function removeBookmark(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  await db
    .update(memberSpiritualBookmarks)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberSpiritualBookmarks.churchId, ctx.churchId),
        eq(memberSpiritualBookmarks.personId, personId),
        eq(memberSpiritualBookmarks.contentId, contentId),
        isNull(memberSpiritualBookmarks.deletedAt),
      ),
    );
  return { bookmarked: false };
}

export async function upsertProgress(
  ctx: Ctx,
  contentId: string,
  body: UpsertProgressBody,
) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(memberSpiritualProgress)
    .where(
      and(
        eq(memberSpiritualProgress.churchId, ctx.churchId),
        eq(memberSpiritualProgress.personId, personId),
        eq(memberSpiritualProgress.contentId, contentId),
        isNull(memberSpiritualProgress.deletedAt),
      ),
    )
    .limit(1);

  const status =
    body.status ??
    (body.positionSeconds != null && body.positionSeconds > 0
      ? 'in_progress'
      : existing?.status ?? 'started');

  if (existing) {
    await db
      .update(memberSpiritualProgress)
      .set({
        status,
        positionSeconds:
          body.positionSeconds ?? existing.positionSeconds,
        lastMediaAssetId:
          body.lastMediaAssetId === undefined
            ? existing.lastMediaAssetId
            : body.lastMediaAssetId,
        completedAt:
          status === 'completed'
            ? existing.completedAt ?? new Date()
            : null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(memberSpiritualProgress.id, existing.id));
  } else {
    await db.insert(memberSpiritualProgress).values({
      id: newId(),
      churchId: ctx.churchId,
      personId,
      contentId,
      status,
      positionSeconds: body.positionSeconds ?? 0,
      lastMediaAssetId: body.lastMediaAssetId ?? null,
      completedAt: status === 'completed' ? new Date() : null,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }

  return getMemberContentActivity(ctx, contentId);
}

export async function upsertReflection(
  ctx: Ctx,
  contentId: string,
  body: UpsertReflectionBody,
) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(memberSpiritualReflections)
    .where(
      and(
        eq(memberSpiritualReflections.churchId, ctx.churchId),
        eq(memberSpiritualReflections.personId, personId),
        eq(memberSpiritualReflections.contentId, contentId),
        isNull(memberSpiritualReflections.deletedAt),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(memberSpiritualReflections)
      .set({
        body: body.body,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(memberSpiritualReflections.id, existing.id));
  } else {
    await db.insert(memberSpiritualReflections).values({
      id: newId(),
      churchId: ctx.churchId,
      personId,
      contentId,
      body: body.body,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
  return getMemberContentActivity(ctx, contentId);
}

export async function listMemberLibrary(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  const db = getDb();

  const [bookmarks, progressRows] = await Promise.all([
    db
      .select()
      .from(memberSpiritualBookmarks)
      .where(
        and(
          eq(memberSpiritualBookmarks.churchId, ctx.churchId),
          eq(memberSpiritualBookmarks.personId, personId),
          isNull(memberSpiritualBookmarks.deletedAt),
        ),
      )
      .orderBy(desc(memberSpiritualBookmarks.updatedAt))
      .limit(50),
    db
      .select()
      .from(memberSpiritualProgress)
      .where(
        and(
          eq(memberSpiritualProgress.churchId, ctx.churchId),
          eq(memberSpiritualProgress.personId, personId),
          isNull(memberSpiritualProgress.deletedAt),
        ),
      )
      .orderBy(desc(memberSpiritualProgress.updatedAt))
      .limit(50),
  ]);

  const contentIds = [
    ...new Set([
      ...bookmarks.map((b) => b.contentId),
      ...progressRows.map((p) => p.contentId),
    ]),
  ];
  if (contentIds.length === 0) {
    return { bookmarks: [], continueListening: [], completed: [] };
  }

  const rows = await db
    .select()
    .from(pastoralContents)
    .where(
      and(
        eq(pastoralContents.churchId, ctx.churchId),
        inArray(pastoralContents.id, contentIds),
        isNull(pastoralContents.deletedAt),
      ),
    );

  const byId = new Map(rows.map((r) => [r.id, r]));
  const progressByContent = new Map(progressRows.map((p) => [p.contentId, p]));

  const mapItem = (contentId: string) => {
    const row = byId.get(contentId);
    if (!row) return null;
    const progress = progressByContent.get(contentId);
    return {
      id: row.id,
      contentType: row.contentType,
      title: row.title,
      summary: row.summary,
      href: `/spiritual-growth/${row.id}`,
      coverUrl: row.coverMediaId
        ? `/api/v1/media/${row.coverMediaId}/content`
        : null,
      progress: progress
        ? {
            status: progress.status,
            positionSeconds: progress.positionSeconds,
            completedAt: progress.completedAt?.toISOString() ?? null,
          }
        : null,
    };
  };

  return {
    bookmarks: bookmarks
      .map((b) => mapItem(b.contentId))
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    continueListening: progressRows
      .filter((p) => p.status === 'started' || p.status === 'in_progress')
      .map((p) => mapItem(p.contentId))
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    completed: progressRows
      .filter((p) => p.status === 'completed')
      .map((p) => mapItem(p.contentId))
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
  };
}

/** Enrich published content with playable media asset metadata for members. */
export async function getPublishedPastoralDetailForMember(
  ctx: Ctx,
  id: string,
) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const promoted = await repo.promoteDueScheduledPastoral(db, ctx);
  if (promoted.length > 0) {
    const { recordPublicationNotice } = await import('./notices');
    for (const row of promoted) {
      void recordPublicationNotice(ctx, row).catch(() => undefined);
    }
  }

  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row || row.status !== 'published') throw notFound();

  const visible = await repo.isPastoralVisibleToMember(db, ctx, personId, id);
  if (!visible) throw notFound();

  const [audiences, mediaLinks, activity, engagement, translations, ministryTags] =
    await Promise.all([
      repo.listPastoralContentAudiences(db, ctx, id),
      repo.listPastoralContentMedia(db, ctx, id),
      getMemberContentActivity(ctx, id),
      getContentEngagement(ctx, id),
      repo.listPastoralContentTranslations(db, ctx, id),
      repo.listPastoralContentMinistryTags(db, ctx, id),
    ]);

  const {
    collectAssetIds,
    loadMediaAssetsById,
    mapLinkToMemberMedia,
  } = await import('./member-media-dto');
  const { resolvePastoralLocalizedFields } = await import(
    './resolve-translation'
  );
  const assets = await loadMediaAssetsById(
    db,
    ctx,
    collectAssetIds(mediaLinks),
  );
  const media = [];
  for (const link of mediaLinks) {
    const mapped = mapLinkToMemberMedia(link, assets);
    if (!mapped) continue;
    media.push({
      ...mapped,
      sortOrder: link.sortOrder,
      originalFileName: link.mediaAssetId
        ? (assets.get(link.mediaAssetId)?.originalFileName ?? null)
        : null,
      kind: mapped.kind === 'other' ? (assets.get(link.mediaAssetId!)?.kind ?? 'other') : mapped.kind,
    });
  }

  const sw = translations.find((t) => t.language === 'sw');
  const localized = resolvePastoralLocalizedFields(
    {
      title: row.title,
      summary: row.summary,
      body: row.body,
      verseText: row.verseText,
      primaryLanguage: row.primaryLanguage,
    },
    sw,
    ctx.locale ?? 'en',
  );

  const base = toPastoralContentResponse(row, audiences, mediaLinks, {
    translations,
    ministryTags,
  });

  return {
    ...base,
    title: localized.title,
    summary: localized.summary,
    body: localized.body,
    verseText: localized.verseText,
    resolvedLanguage: localized.resolvedLanguage,
    media,
    activity,
    engagement,
    links: {
      event: row.eventId
        ? { id: row.eventId, href: `/events/${row.eventId}` }
        : null,
      venue: row.venueId ? { id: row.venueId } : null,
      ministryTags: ministryTags.map((t) => ({
        id: t.organisationalUnitId,
      })),
    },
  };
}
