import { and, asc, count, desc, eq, gte, inArray, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { getEnv } from '@/platform/config/env';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { memberPostMedia, memberPostNotices, memberPosts } from './db-schema';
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

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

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
  if (useTwiggaDocs()) {
    const doc = await twigga.getMemberPostTwigga(ctx, id);
    return doc ? fromTwiggaDoc(doc) : null;
  }
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return null;
  const media = await db
    .select()
    .from(memberPostMedia)
    .where(
      and(
        eq(memberPostMedia.churchId, ctx.churchId),
        eq(memberPostMedia.postId, id),
        isNull(memberPostMedia.deletedAt),
      ),
    )
    .orderBy(memberPostMedia.sortOrder);
  return {
    post: row as MemberPostRow,
    media: media as MemberPostMediaRow[],
  };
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
  if (useTwiggaDocs()) {
    await twigga.insertMemberPostTwigga(ctx, input);
    return;
  }
  await db.insert(memberPosts).values({
    id: input.id,
    churchId: ctx.churchId,
    personId: input.personId,
    body: input.body,
    audienceType: input.audienceType,
    organisationalUnitId: input.organisationalUnitId,
    status: 'pending',
    holdReason: input.holdReason,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  for (const item of input.media) {
    await db.insert(memberPostMedia).values({
      id: newId(),
      churchId: ctx.churchId,
      postId: input.id,
      mediaAssetId: item.mediaAssetId,
      sortOrder: item.sortOrder,
      altText: item.altText,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
}

export async function listMemberPostsByPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  opts: { status?: string; limit: number },
): Promise<MemberPostWithMedia[]> {
  if (useTwiggaDocs()) {
    const docs = await twigga.listMemberPostsByPersonTwigga(ctx, personId, opts);
    return docs.map(fromTwiggaDoc);
  }
  const conditions = [
    eq(memberPosts.churchId, ctx.churchId),
    eq(memberPosts.personId, personId),
    isNull(memberPosts.deletedAt),
  ];
  if (opts.status) conditions.push(eq(memberPosts.status, opts.status));
  const rows = await db
    .select()
    .from(memberPosts)
    .where(and(...conditions))
    .orderBy(desc(memberPosts.createdAt))
    .limit(opts.limit);
  const out: MemberPostWithMedia[] = [];
  for (const row of rows) {
    const media = await db
      .select()
      .from(memberPostMedia)
      .where(
        and(
          eq(memberPostMedia.churchId, ctx.churchId),
          eq(memberPostMedia.postId, row.id),
          isNull(memberPostMedia.deletedAt),
        ),
      )
      .orderBy(memberPostMedia.sortOrder);
    out.push({
      post: row as MemberPostRow,
      media: media as MemberPostMediaRow[],
    });
  }
  return out;
}

export async function listPendingMemberPostRows(
  db: Db,
  ctx: Ctx,
  limit: number,
): Promise<MemberPostWithMedia[]> {
  if (useTwiggaDocs()) {
    const docs = await twigga.listPendingMemberPostsTwigga(ctx, limit);
    return docs.map(fromTwiggaDoc);
  }
  const rows = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.status, 'pending'),
        isNull(memberPosts.deletedAt),
      ),
    )
    .orderBy(asc(memberPosts.createdAt))
    .limit(limit);
  const out: MemberPostWithMedia[] = [];
  for (const row of rows) {
    const media = await db
      .select()
      .from(memberPostMedia)
      .where(
        and(
          eq(memberPostMedia.churchId, ctx.churchId),
          eq(memberPostMedia.postId, row.id),
          isNull(memberPostMedia.deletedAt),
        ),
      )
      .orderBy(memberPostMedia.sortOrder);
    out.push({
      post: row as MemberPostRow,
      media: media as MemberPostMediaRow[],
    });
  }
  return out;
}

export async function listPublishedMemberPostRows(
  db: Db,
  ctx: Ctx,
  limit: number,
): Promise<MemberPostRow[]> {
  if (useTwiggaDocs()) {
    const docs = await twigga.listPublishedMemberPostsTwigga(ctx, limit);
    return docs.map((d) => fromTwiggaDoc(d).post);
  }
  return (await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.status, 'published'),
        isNull(memberPosts.deletedAt),
      ),
    )
    .orderBy(desc(memberPosts.publishedAt), desc(memberPosts.id))
    .limit(limit)) as MemberPostRow[];
}

export async function countMemberPostsSince(
  db: Db,
  ctx: Ctx,
  personId: string,
  since: Date,
): Promise<number> {
  if (useTwiggaDocs()) {
    return twigga.countMemberPostsSinceTwigga(ctx, personId, since);
  }
  const [today] = await db
    .select({ total: count() })
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.personId, personId),
        gte(memberPosts.createdAt, since),
        isNull(memberPosts.deletedAt),
      ),
    );
  return Number(today?.total ?? 0);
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
  if (useTwiggaDocs()) {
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
  await db
    .update(memberPosts)
    .set({
      ...patch,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)),
    );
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
  if (useTwiggaDocs()) {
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
  await db
    .update(memberPostMedia)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberPostMedia.postId, postId),
        eq(memberPostMedia.churchId, ctx.churchId),
        isNull(memberPostMedia.deletedAt),
      ),
    );
  for (const item of media) {
    await db.insert(memberPostMedia).values({
      id: newId(),
      churchId: ctx.churchId,
      postId,
      mediaAssetId: item.mediaAssetId,
      sortOrder: item.sortOrder,
      altText: item.altText,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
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
  if (useTwiggaDocs()) {
    await twigga.insertMemberPostNoticeTwigga(ctx, input);
    return;
  }
  await db.insert(memberPostNotices).values({
    id: newId(),
    churchId: ctx.churchId,
    personId: input.personId,
    postId: input.postId,
    kind: input.kind,
    body: input.body,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listMediaForPosts(
  db: Db,
  ctx: Ctx,
  postIds: string[],
): Promise<MemberPostMediaRow[]> {
  if (postIds.length === 0) return [];
  if (useTwiggaDocs()) {
    const out: MemberPostMediaRow[] = [];
    for (const id of postIds) {
      const doc = await twigga.getMemberPostTwigga(ctx, id);
      if (!doc) continue;
      out.push(...fromTwiggaDoc(doc).media);
    }
    return out;
  }
  return (await db
    .select()
    .from(memberPostMedia)
    .where(
      and(
        eq(memberPostMedia.churchId, ctx.churchId),
        inArray(memberPostMedia.postId, postIds),
        isNull(memberPostMedia.deletedAt),
      ),
    )) as MemberPostMediaRow[];
}
