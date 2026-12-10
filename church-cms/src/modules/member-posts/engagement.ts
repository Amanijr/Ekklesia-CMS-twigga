import type { Ctx } from '@/platform/auth';
import { newId } from '@/platform/db/ids';
import { forbidden, notFound, rateLimited } from '@/platform/errors';
import { requirePersonId } from './policies';
import type {
  CreateMemberPostCommentBody,
  ReportMemberPostBody,
  SetMemberPostReactionBody,
} from './schemas';

const MAX_COMMENTS = 30;

async function assertPublishedPost(ctx: Ctx, postId: string) {
  
    const { getPublishedMemberPostTwigga } = await import('./engagement-twigga');
    const row = await getPublishedMemberPostTwigga(ctx, postId);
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
  
    const tw = await import('./engagement-twigga');
    const existing = await tw.findMemberPostReactionTwigga(ctx, postId, personId);
    const now = new Date().toISOString();
    await tw.saveMemberPostReactionTwigga(ctx, {
      ...(existing ?? {}),
      id: `${postId}_${personId}`,
      churchId: ctx.churchId,
      postId,
      personId,
      reactionCode: body.reactionCode,
      deletedAt: null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      createdBy: existing?.createdBy ?? ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
    return getMemberPostEngagement(ctx, postId);
}

export async function clearMemberPostReaction(ctx: Ctx, postId: string) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  
    const tw = await import('./engagement-twigga');
    const existing = await tw.findMemberPostReactionTwigga(ctx, postId, personId);
    if (existing && !existing.deletedAt) {
      await tw.saveMemberPostReactionTwigga(ctx, {
        ...existing,
        deletedAt: new Date().toISOString(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date().toISOString(),
      });
    }
    return getMemberPostEngagement(ctx, postId);
}

export async function createMemberPostComment(
  ctx: Ctx,
  postId: string,
  body: CreateMemberPostCommentBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  
    const tw = await import('./engagement-twigga');
    if (body.parentId) {
      const parent = await tw.getMemberPostCommentTwigga(ctx, body.parentId);
      if (
        !parent ||
        parent.deletedAt ||
        String(parent.postId) !== postId
      ) {
        throw notFound();
      }
      if (parent.parentId) {
        throw forbidden('Only one reply level is allowed.');
      }
    }
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const today = (await tw.listMemberPostCommentsTwigga(ctx, postId)).filter(
      (c) =>
        !c.deletedAt &&
        String(c.personId) === personId &&
        new Date(String(c.createdAt)).getTime() >= since,
    );
    if (today.length >= MAX_COMMENTS) {
      throw rateLimited('Comment limit reached for this post.');
    }
    const now = new Date().toISOString();
    await tw.saveMemberPostCommentTwigga(ctx, {
      id: newId(),
      churchId: ctx.churchId,
      postId,
      personId,
      parentId: body.parentId ?? null,
      body: body.body.trim(),
      status: 'visible',
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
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
  
    const tw = await import('./engagement-twigga');
    const row = await tw.getMemberPostCommentTwigga(ctx, commentId);
    if (
      !row ||
      row.deletedAt ||
      String(row.postId) !== postId ||
      String(row.personId) !== personId
    ) {
      throw notFound();
    }
    await tw.saveMemberPostCommentTwigga(ctx, {
      ...row,
      status: 'removed',
      deletedAt: new Date().toISOString(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date().toISOString(),
    });
    return getMemberPostEngagement(ctx, postId);
}

export async function reportMemberPost(
  ctx: Ctx,
  postId: string,
  body: ReportMemberPostBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const { saveMemberPostReportTwigga } = await import('./engagement-twigga');
  const now = new Date().toISOString();
  await saveMemberPostReportTwigga(ctx, {
    id: newId(),
    churchId: ctx.churchId,
    postId,
    reporterPersonId: personId,
    reason: body.reason.trim(),
    status: 'open',
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return { ok: true as const };
}

export async function getMemberPostEngagement(ctx: Ctx, postId: string) {
  const personId = requirePersonId(ctx);
  await assertPublishedPost(ctx, postId);
  const tw = await import('./engagement-twigga');
  const reactions = await tw.listMemberPostReactionsTwigga(ctx, postId);
  const mine = reactions.find((r) => String(r.personId) === personId);
  const comments = (await tw.listMemberPostCommentsTwigga(ctx, postId)).filter(
    (c) => !c.deletedAt && c.status === 'visible',
  );
  const mapped = [];
  for (const comment of comments) {
    const displayName = await tw.displayNameForPersonTwigga(
      ctx,
      String(comment.personId),
    );
    mapped.push({
      id: String(comment.id),
      displayName: displayName ?? 'Member',
      parentId: typeof comment.parentId === 'string' ? comment.parentId : null,
      body: String(comment.body ?? ''),
      status: String(comment.status ?? 'visible'),
      isMine: String(comment.personId) === personId,
      createdAt: new Date(String(comment.createdAt)).toISOString(),
    });
  }
  return {
    reactionsEnabled: true as const,
    commentsEnabled: true as const,
    repliesEnabled: true as const,
    reactionTotal: reactions.length,
    commentTotal: mapped.length,
    myReaction:
      typeof mine?.reactionCode === 'string' ? mine.reactionCode : null,
    showCounts: false as const,
    comments: mapped,
  };
}
