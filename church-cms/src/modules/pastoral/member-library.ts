import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { forbidden, notFound } from '@/platform/errors';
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
  const tw = await import('./leftovers-twigga');
  const bookmark = await tw.findLibraryDocTwigga(
    ctx,
    'member_spiritual_bookmarks',
    personId,
    contentId,
  );
  const progress = await tw.findLibraryDocTwigga(
    ctx,
    'member_spiritual_progress',
    personId,
    contentId,
  );
  const reflection = await tw.findLibraryDocTwigga(
    ctx,
    'member_spiritual_reflections',
    personId,
    contentId,
  );
  return {
    bookmarked: Boolean(bookmark),
    progress: progress
      ? {
          status: String(progress.status ?? 'started'),
          positionSeconds: Number(progress.positionSeconds ?? 0),
          lastMediaAssetId:
            typeof progress.lastMediaAssetId === 'string'
              ? progress.lastMediaAssetId
              : null,
          completedAt: progress.completedAt
            ? new Date(String(progress.completedAt)).toISOString()
            : null,
          updatedAt: new Date(String(progress.updatedAt)).toISOString(),
        }
      : null,
    reflection: reflection
      ? {
          body: String(reflection.body ?? ''),
          updatedAt: new Date(String(reflection.updatedAt)).toISOString(),
        }
      : null,
  };
}

export async function addBookmark(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  const tw = await import('./leftovers-twigga');
  const existing = await tw.findLibraryDocTwigga(
    ctx,
    'member_spiritual_bookmarks',
    personId,
    contentId,
  );
  if (existing) return { bookmarked: true };
  const now = new Date().toISOString();
  await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_bookmarks', {
    id: newId(),
    churchId: ctx.churchId,
    personId,
    contentId,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return { bookmarked: true };
}

export async function removeBookmark(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const tw = await import('./leftovers-twigga');
  const existing = await tw.findLibraryDocTwigga(
    ctx,
    'member_spiritual_bookmarks',
    personId,
    contentId,
  );
  if (existing) {
    await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_bookmarks', {
      ...existing,
      deletedAt: new Date().toISOString(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date().toISOString(),
    });
  }
  return { bookmarked: false };
}

export async function upsertProgress(
  ctx: Ctx,
  contentId: string,
  body: UpsertProgressBody,
) {
  const personId = requirePersonId(ctx);
  await assertContentVisible(ctx, contentId);
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.findLibraryDocTwigga(
      ctx,
      'member_spiritual_progress',
      personId,
      contentId,
    );
    const status =
      body.status ??
      (body.positionSeconds != null && body.positionSeconds > 0
        ? 'in_progress'
        : existing
          ? String(existing.status ?? 'started')
          : 'started');
    const now = new Date().toISOString();
    if (existing) {
      await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_progress', {
        ...existing,
        status,
        positionSeconds:
          body.positionSeconds ?? Number(existing.positionSeconds ?? 0),
        lastMediaAssetId:
          body.lastMediaAssetId === undefined
            ? existing.lastMediaAssetId ?? null
            : body.lastMediaAssetId,
        completedAt:
          status === 'completed'
            ? existing.completedAt ?? now
            : null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
        deletedAt: null,
      });
    } else {
      await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_progress', {
        id: newId(),
        churchId: ctx.churchId,
        personId,
        contentId,
        status,
        positionSeconds: body.positionSeconds ?? 0,
        lastMediaAssetId: body.lastMediaAssetId ?? null,
        completedAt: status === 'completed' ? now : null,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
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
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.findLibraryDocTwigga(
      ctx,
      'member_spiritual_reflections',
      personId,
      contentId,
    );
    const now = new Date().toISOString();
    if (existing) {
      await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_reflections', {
        ...existing,
        body: body.body,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
      });
    } else {
      await tw.saveLibraryDocTwigga(ctx, 'member_spiritual_reflections', {
        id: newId(),
        churchId: ctx.churchId,
        personId,
        contentId,
        body: body.body,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
      });
    }
    return getMemberContentActivity(ctx, contentId);
}

export async function listMemberLibrary(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  const tw = await import('./leftovers-twigga');
  const { getPastoralContentTwigga, contentRowFromDoc } = await import(
    './repository-twigga'
  );
  const bookmarks = (
    await tw.listLibraryDocsTwigga(ctx, 'member_spiritual_bookmarks', personId)
  ).slice(0, 50);
  const progressRows = (
    await tw.listLibraryDocsTwigga(ctx, 'member_spiritual_progress', personId)
  ).slice(0, 50);
  const contentIds = [
    ...new Set([
      ...bookmarks.map((b) => String(b.contentId)),
      ...progressRows.map((p) => String(p.contentId)),
    ]),
  ];
  if (contentIds.length === 0) {
    return { bookmarks: [], continueListening: [], completed: [] };
  }
  const byId = new Map<
    string,
    ReturnType<typeof contentRowFromDoc>
  >();
  for (const id of contentIds) {
    const doc = await getPastoralContentTwigga(ctx, id);
    if (doc && !doc.deletedAt) byId.set(id, contentRowFromDoc(doc));
  }
  const progressByContent = new Map(
    progressRows.map((p) => [String(p.contentId), p]),
  );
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
            status: String(progress.status ?? 'started'),
            positionSeconds: Number(progress.positionSeconds ?? 0),
            completedAt: progress.completedAt
              ? new Date(String(progress.completedAt)).toISOString()
              : null,
          }
        : null,
    };
  };
  return {
    bookmarks: bookmarks
      .map((b) => mapItem(String(b.contentId)))
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    continueListening: progressRows
      .filter(
        (p) => p.status === 'started' || p.status === 'in_progress',
      )
      .map((p) => mapItem(String(p.contentId)))
      .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    completed: progressRows
      .filter((p) => p.status === 'completed')
      .map((p) => mapItem(String(p.contentId)))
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
