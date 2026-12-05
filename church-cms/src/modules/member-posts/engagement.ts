import { and, asc, count, eq, gte, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { people } from '@/modules/people/db-schema';
import { forbidden, notFound, rateLimited } from '@/platform/errors';
import {
  memberPostComments,
  memberPostReactions,
  memberPostReports,
  memberPosts,
} from './db-schema';
import { requirePersonId } from './policies';
import type {
  CreateMemberPostCommentBody,
  ReportMemberPostBody,
  SetMemberPostReactionBody,
} from './schemas';

const MAX_COMMENTS = 30;

async function assertPublishedPost(ctx: Ctx, postId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, postId),
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.status, 'published'),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return row;
}

export async function setMemberPostReaction(
  ctx: Ctx,
  postId: string,
  body: SetMemberPostReactionBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();

  // Include soft-deleted rows so re-react restores instead of unique-index failing.
  const [existing] = await db
    .select()
    .from(memberPostReactions)
    .where(
      and(
        eq(memberPostReactions.churchId, ctx.churchId),
        eq(memberPostReactions.postId, postId),
        eq(memberPostReactions.personId, personId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(memberPostReactions)
      .set({
        reactionCode: body.reactionCode,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(memberPostReactions.id, existing.id));
  } else {
    await db.insert(memberPostReactions).values({
      id: newId(),
      churchId: ctx.churchId,
      postId,
      personId,
      reactionCode: body.reactionCode,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }

  return getMemberPostEngagement(ctx, postId);
}

export async function clearMemberPostReaction(ctx: Ctx, postId: string) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();
  await db
    .update(memberPostReactions)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberPostReactions.churchId, ctx.churchId),
        eq(memberPostReactions.postId, postId),
        eq(memberPostReactions.personId, personId),
        isNull(memberPostReactions.deletedAt),
      ),
    );
  return getMemberPostEngagement(ctx, postId);
}

export async function createMemberPostComment(
  ctx: Ctx,
  postId: string,
  body: CreateMemberPostCommentBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();

  if (body.parentId) {
    const [parent] = await db
      .select()
      .from(memberPostComments)
      .where(
        and(
          eq(memberPostComments.id, body.parentId),
          eq(memberPostComments.postId, postId),
          eq(memberPostComments.churchId, ctx.churchId),
          isNull(memberPostComments.deletedAt),
        ),
      )
      .limit(1);
    if (!parent) throw notFound();
    if (parent.parentId) {
      throw forbidden('Only one reply level is allowed.');
    }
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [today] = await db
    .select({ total: count() })
    .from(memberPostComments)
    .where(
      and(
        eq(memberPostComments.churchId, ctx.churchId),
        eq(memberPostComments.postId, postId),
        eq(memberPostComments.personId, personId),
        gte(memberPostComments.createdAt, since),
        isNull(memberPostComments.deletedAt),
      ),
    );
  if (Number(today?.total ?? 0) >= MAX_COMMENTS) {
    throw rateLimited('Comment limit reached for this post.');
  }

  await db.insert(memberPostComments).values({
    id: newId(),
    churchId: ctx.churchId,
    postId,
    personId,
    parentId: body.parentId ?? null,
    body: body.body.trim(),
    status: 'visible',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });

  return getMemberPostEngagement(ctx, postId);
}

export async function deleteOwnMemberPostComment(
  ctx: Ctx,
  postId: string,
  commentId: string,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPostComments)
    .where(
      and(
        eq(memberPostComments.id, commentId),
        eq(memberPostComments.postId, postId),
        eq(memberPostComments.churchId, ctx.churchId),
        eq(memberPostComments.personId, personId),
        isNull(memberPostComments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();

  await db
    .update(memberPostComments)
    .set({
      status: 'removed',
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(memberPostComments.id, commentId));

  return getMemberPostEngagement(ctx, postId);
}

export async function reportMemberPost(
  ctx: Ctx,
  postId: string,
  body: ReportMemberPostBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();
  await db.insert(memberPostReports).values({
    id: newId(),
    churchId: ctx.churchId,
    postId,
    reporterPersonId: personId,
    reason: body.reason.trim(),
    status: 'open',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return { ok: true as const };
}

export async function getMemberPostEngagement(ctx: Ctx, postId: string) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const db = getDb();

  const [totalRow] = await db
    .select({ total: count() })
    .from(memberPostReactions)
    .where(
      and(
        eq(memberPostReactions.churchId, ctx.churchId),
        eq(memberPostReactions.postId, postId),
        isNull(memberPostReactions.deletedAt),
      ),
    );

  const [mine] = await db
    .select()
    .from(memberPostReactions)
    .where(
      and(
        eq(memberPostReactions.churchId, ctx.churchId),
        eq(memberPostReactions.postId, postId),
        eq(memberPostReactions.personId, personId),
        isNull(memberPostReactions.deletedAt),
      ),
    )
    .limit(1);

  const commentRows = await db
    .select({
      comment: memberPostComments,
      displayName: people.displayName,
    })
    .from(memberPostComments)
    .leftJoin(people, eq(people.id, memberPostComments.personId))
    .where(
      and(
        eq(memberPostComments.churchId, ctx.churchId),
        eq(memberPostComments.postId, postId),
        eq(memberPostComments.status, 'visible'),
        isNull(memberPostComments.deletedAt),
      ),
    )
    .orderBy(asc(memberPostComments.createdAt));

  return {
    reactionsEnabled: true as const,
    commentsEnabled: true as const,
    repliesEnabled: true as const,
    reactionTotal: Number(totalRow?.total ?? 0),
    commentTotal: commentRows.length,
    myReaction: mine?.reactionCode ?? null,
    showCounts: false as const,
    comments: commentRows.map(({ comment, displayName }) => ({
      id: comment.id,
      displayName: displayName ?? 'Member',
      parentId: comment.parentId,
      body: comment.body,
      status: comment.status,
      isMine: comment.personId === personId,
      createdAt: comment.createdAt.toISOString(),
    })),
  };
}
