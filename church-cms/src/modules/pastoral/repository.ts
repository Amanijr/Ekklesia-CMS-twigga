import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { validationFailed } from '@/platform/errors';
import { listActiveUnitIdsForPerson } from '@/modules/ministries';
import { updateMediaAsset } from '@/modules/media/repository';
import type {
  CreatePastoralContentBody,
  ListPastoralContentsQuery,
  UpdatePastoralContentBody,
} from './schemas';
import { parseYouTubeUrl } from './external-video';
import { toPastoralContentResponse } from './mappers';
import * as twigga from './repository-twigga';

type MediaLinkInput = NonNullable<CreatePastoralContentBody['media']>[number];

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

export async function getPastoralContent(db: Db, ctx: Ctx, id: string) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, id);
    return doc ? twigga.contentRowFromDoc(doc) : null;
}

export async function listPastoralContentAudiences(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.audienceRowsFromDoc(doc) : [];
}

export async function listPastoralContentMedia(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.mediaRowsFromDoc(doc) : [];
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
  
    return twigga.listPastoralContentsTwigga(ctx, query);
}

export async function listAudiencesForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.audienceRowsFromDoc(d));
}

export async function listMediaForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.mediaRowsFromDoc(d));
}

export async function listTranslationsForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.translationRowsFromDoc(d));
}

export async function listMinistryTagsForContents(
  db: Db,
  ctx: Ctx,
  contentIds: string[],
) {
  if (contentIds.length === 0) return [];
  
    const docs = await twigga.getDocsByIdsTwigga(ctx, contentIds);
    return docs.flatMap((d) => twigga.ministryTagRowsFromDoc(d));
}

export async function getContentVersionByNo(
  db: Db,
  ctx: Ctx,
  contentId: string,
  versionNo: number,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return null;
    return (
      twigga
        .versionRowsFromDoc(doc)
        .find((v) => v.versionNo === versionNo) ?? null
    );
}

export async function updatePastoralContent(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdatePastoralContentBody,
  options: { markLiveEdited?: boolean } = {},
) {
  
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

export async function softDeletePastoralContent(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<boolean> {
  
    return twigga.softDeletePastoralContentTwigga(ctx, id);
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
  
    await twigga.setPastoralContentStatusTwigga(ctx, id, status, opts);
    return;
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
  
    return twigga.promoteDueScheduledPastoralTwigga(ctx);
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
  const docs = await listPublishedPastoralDocsVisibleToMember(
    db,
    ctx,
    personId,
    opts,
  );
  return docs.map((d) => twigga.contentRowFromDoc(d));
}

/** Same as listPublishedPastoralForMember but keeps nested media / audiences. */
export async function listPublishedPastoralDocsVisibleToMember(
  db: Db,
  ctx: Ctx,
  personId: string,
  opts: {
    showInHome?: boolean;
    showInSpiritualGrowth?: boolean;
    limit?: number;
  } = {},
) {
  const [unitIds, docs] = await Promise.all([
    listActiveUnitIdsForPerson(db, ctx, personId),
    twigga.listPublishedPastoralDocsTwigga(ctx, opts),
  ]);
  const unitIdSet = new Set(unitIds);
  return docs
    .filter((doc) =>
      isAudienceVisibleToMember(
        twigga.audienceRowsFromDoc(doc).map((a) => ({
          audienceType: a.audienceType,
          organisationalUnitId: a.organisationalUnitId,
        })),
        unitIdSet,
      ),
    )
    .slice(0, opts.limit ?? 50);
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
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc || doc.status !== 'published') return false;
    const unitIdSet = new Set(
      await listActiveUnitIdsForPerson(db, ctx, personId),
    );
    return isAudienceVisibleToMember(
      twigga.audienceRowsFromDoc(doc).map((a) => ({
        audienceType: a.audienceType,
        organisationalUnitId: a.organisationalUnitId,
      })),
      unitIdSet,
    );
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
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return 1;
    const max = Math.max(
      0,
      ...twigga.versionRowsFromDoc(doc).map((v) => v.versionNo),
    );
    return max + 1;
}

export async function insertContentVersion(
  db: Db,
  ctx: Ctx,
  contentId: string,
  snapshot: Record<string, unknown>,
) {
  
    return twigga.insertContentVersionTwigga(ctx, contentId, snapshot);
}

export async function listContentVersions(db: Db, ctx: Ctx, contentId: string) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.versionRowsFromDoc(doc).slice(0, 50) : [];
}

export async function getContentVersion(
  db: Db,
  ctx: Ctx,
  contentId: string,
  versionId: string,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    if (!doc) return null;
    return (
      twigga.versionRowsFromDoc(doc).find((v) => v.id === versionId) ?? null
    );
}

export async function listPastoralContentTranslations(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.translationRowsFromDoc(doc) : [];
}

export async function listPastoralContentMinistryTags(
  db: Db,
  ctx: Ctx,
  contentId: string,
) {
  
    const doc = await twigga.getPastoralContentTwigga(ctx, contentId);
    return doc ? twigga.ministryTagRowsFromDoc(doc) : [];
}

export function snapshotFromContent(
  row: Parameters<typeof toPastoralContentResponse>[0],
  audiences: Parameters<typeof toPastoralContentResponse>[1] = [],
  media: Parameters<typeof toPastoralContentResponse>[2] = [],
  extras: Parameters<typeof toPastoralContentResponse>[3] = {},
) {
  return toPastoralContentResponse(
    row,
    audiences,
    media,
    extras,
  ) as unknown as Record<string, unknown>;
}
