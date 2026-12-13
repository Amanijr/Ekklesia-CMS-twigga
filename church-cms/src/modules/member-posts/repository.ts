import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import * as twigga from './repository-twigga';

export type MemberPostRow = {
  id: string;
  churchId: string;
  personId: string;
  body: string;
  audienceType: string;
  organisationalUnitId: string | null;
  status: string;
  declineReason: string | null;
  holdReason: string | null;
  publishedAt: Date | null;
  editedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: Date | null;
};

export type MemberPostMediaRow = {
  id: string;
  churchId: string;
  postId: string;
  mediaAssetId: string;
  sortOrder: number;
  altText: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: Date | null;
};

export type MemberPostWithMedia = {
  post: MemberPostRow;
  media: MemberPostMediaRow[];
};

function fromTwiggaDoc(doc: twigga.MemberPostDoc): MemberPostWithMedia {
  return {
    post: {
      id: doc.id,
      churchId: doc.churchId,
      personId: doc.personId,
      body: doc.body,
      audienceType: doc.audienceType,
      organisationalUnitId: doc.organisationalUnitId,
      status: doc.status,
      declineReason: doc.declineReason,
      holdReason: doc.holdReason,
      publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
      editedAt: doc.editedAt ? new Date(doc.editedAt) : null,
      createdAt: new Date(doc.createdAt),
      updatedAt: new Date(doc.updatedAt),
      createdBy: doc.createdBy,
      updatedBy: doc.updatedBy,
      deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
    },
    media: doc.media
      .filter((m) => !m.deletedAt)
      .map((m) => ({
        id: m.id,
        churchId: m.churchId,
        postId: m.postId,
        mediaAssetId: m.mediaAssetId,
        sortOrder: m.sortOrder,
        altText: m.altText,
        createdAt: new Date(m.createdAt),
        updatedAt: new Date(m.updatedAt),
        createdBy: m.createdBy,
        updatedBy: m.updatedBy,
        deletedAt: m.deletedAt ? new Date(m.deletedAt) : null,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

export async function getMemberPostRow(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<MemberPostWithMedia | null> {
  
    const doc = await twigga.getMemberPostTwigga(ctx, id);
    return doc ? fromTwiggaDoc(doc) : null;
}

export async function insertMemberPostWithMedia(
  db: Db,
  ctx: Ctx,
  input: {
    id: string;
    personId: string;
    body: string;
    audienceType: string;
    organisationalUnitId: string | null;
    holdReason: string | null;
    media: Array<{
      mediaAssetId: string;
      sortOrder: number;
      altText: string | null;
    }>;
  },
): Promise<void> {
  
    await twigga.insertMemberPostTwigga(ctx, input);
    return;
}

export async function listMemberPostsByPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  opts: { status?: string; limit: number },
): Promise<MemberPostWithMedia[]> {
  
    const docs = await twigga.listMemberPostsByPersonTwigga(ctx, personId, opts);
    return docs.map(fromTwiggaDoc);
}

export async function listPendingMemberPostRows(
  db: Db,
  ctx: Ctx,
  limit: number,
): Promise<MemberPostWithMedia[]> {
  
    const docs = await twigga.listPendingMemberPostsTwigga(ctx, limit);
    return docs.map(fromTwiggaDoc);
}

export async function listPublishedMemberPostRows(
  db: Db,
  ctx: Ctx,
  limit: number,
): Promise<MemberPostRow[]> {
  const packed = await listPublishedMemberPostsWithMedia(db, ctx, limit);
  return packed.map((p) => p.post);
}

export async function listPublishedMemberPostsWithMedia(
  db: Db,
  ctx: Ctx,
  limit: number,
): Promise<MemberPostWithMedia[]> {
  const docs = await twigga.listPublishedMemberPostsTwigga(ctx, limit);
  return docs.map(fromTwiggaDoc);
}

export async function countMemberPostsSince(
  db: Db,
  ctx: Ctx,
  personId: string,
  since: Date,
): Promise<number> {
  
    return twigga.countMemberPostsSinceTwigga(ctx, personId, since);
}

export async function patchMemberPostRow(
  db: Db,
  ctx: Ctx,
  id: string,
  patch: {
    body?: string;
    audienceType?: string;
    organisationalUnitId?: string | null;
    status?: string;
    declineReason?: string | null;
    holdReason?: string | null;
    publishedAt?: Date | null;
    editedAt?: Date | null;
    deletedAt?: Date | null;
  },
): Promise<void> {
  
    await twigga.patchMemberPostTwigga(ctx, id, {
      body: patch.body,
      audienceType: patch.audienceType,
      organisationalUnitId: patch.organisationalUnitId,
      status: patch.status,
      declineReason: patch.declineReason,
      holdReason: patch.holdReason,
      publishedAt: patch.publishedAt
        ? patch.publishedAt.toISOString()
        : patch.publishedAt === null
          ? null
          : undefined,
      editedAt: patch.editedAt
        ? patch.editedAt.toISOString()
        : patch.editedAt === null
          ? null
          : undefined,
      deletedAt: patch.deletedAt
        ? patch.deletedAt.toISOString()
        : patch.deletedAt === null
          ? null
          : undefined,
    });
    return;
}

export async function replaceMemberPostMedia(
  db: Db,
  ctx: Ctx,
  postId: string,
  media: Array<{
    mediaAssetId: string;
    sortOrder: number;
    altText: string | null;
  }>,
): Promise<void> {
  
    const current = await twigga.getMemberPostTwigga(ctx, postId);
    if (!current) return;
    const now = new Date().toISOString();
    const softDeleted = current.media.map((m) =>
      m.deletedAt
        ? m
        : {
            ...m,
            deletedAt: now,
            updatedAt: now,
            updatedBy: ctx.actor.userAccountId,
          },
    );
    const nextMedia: twigga.MemberPostMediaDoc[] = [
      ...softDeleted,
      ...media.map((item) => ({
        id: newId(),
        churchId: ctx.churchId,
        postId,
        mediaAssetId: item.mediaAssetId,
        sortOrder: item.sortOrder,
        altText: item.altText,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
      })),
    ];
    await twigga.patchMemberPostTwigga(ctx, postId, { media: nextMedia });
    return;
}

export async function insertMemberPostNotice(
  db: Db,
  ctx: Ctx,
  input: {
    personId: string;
    postId: string;
    kind: string;
    body: string;
  },
): Promise<void> {
  
    await twigga.insertMemberPostNoticeTwigga(ctx, input);
    return;
}

export async function listMediaForPosts(
  db: Db,
  ctx: Ctx,
  postIds: string[],
): Promise<MemberPostMediaRow[]> {
  if (postIds.length === 0) return [];
  
    const { mapWithConcurrency } = await import('@/platform/twigga/document');
    const docs = await mapWithConcurrency(postIds, (id) =>
      twigga.getMemberPostTwigga(ctx, id),
    );
    const out: MemberPostMediaRow[] = [];
    for (const doc of docs) {
      if (!doc) continue;
      out.push(...fromTwiggaDoc(doc).media);
    }
    return out;
}
