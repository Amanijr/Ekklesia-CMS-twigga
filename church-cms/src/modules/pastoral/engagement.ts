import { and, asc, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import {
  conflict,
  forbidden,
  notFound,
  rateLimited,
  validationFailed,
} from '@/platform/errors';
import { people } from '@/modules/people/db-schema';
import {
  PASTORAL_REACTION_CODES,
  PASTORAL_REPORT_STATUSES,
  type PastoralCommentStatus,
  type PastoralReactionCode,
  type PastoralReportStatus,
} from './constants';
import {
  pastoralContentCommentReports,
  pastoralContentComments,
  pastoralContentReactions,
  pastoralContents,
} from './db-schema';
import { assertCanModeratePastoralContent } from './policies';
import * as repo from './repository';

const MAX_COMMENTS_PER_CONTENT = 30;
const MAX_BODY = 2_000;

export const setReactionBodySchema = z
  .object({
    reactionCode: z.enum(PASTORAL_REACTION_CODES),
  })
  .strict();
export type SetReactionBody = z.infer<typeof setReactionBodySchema>;

export const createCommentBodySchema = z
  .object({
    body: z.string().trim().min(1).max(MAX_BODY),
    parentId: z.guid().optional(),
  })
  .strict();
export type CreateCommentBody = z.infer<typeof createCommentBodySchema>;

export const updateCommentBodySchema = z
  .object({
    body: z.string().trim().min(1).max(MAX_BODY),
  })
  .strict();
export type UpdateCommentBody = z.infer<typeof updateCommentBodySchema>;

export const reportCommentBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
export type ReportCommentBody = z.infer<typeof reportCommentBodySchema>;

export const moderateCommentBodySchema = z
  .object({
    action: z.enum(['hide', 'restore', 'remove']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type ModerateCommentBody = z.infer<typeof moderateCommentBodySchema>;

export const resolveReportBodySchema = z
  .object({
    action: z.enum(['resolve', 'dismiss']),
    note: z.string().trim().max(500).optional(),
    /** Optionally apply a moderation action on the comment in the same step. */
    commentAction: z.enum(['hide', 'remove']).optional(),
  })
  .strict();
export type ResolveReportBody = z.infer<typeof resolveReportBodySchema>;

export const listReportsQuerySchema = z
  .object({
    status: z.enum(PASTORAL_REPORT_STATUSES).optional().default('open'),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  })
  .strict();
export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;

function requirePersonId(ctx: Ctx): string {
  if (!ctx.actor.personId) throw forbidden();
  return ctx.actor.personId;
}

async function assertPublishedVisible(ctx: Ctx, contentId: string) {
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

function mapComment(
  row: typeof pastoralContentComments.$inferSelect,
  displayName: string | null,
  viewerPersonId: string,
  opts?: { includeModeration?: boolean },
) {
  const base = {
    id: row.id,
    contentId: row.contentId,
    displayName: displayName ?? 'Member',
    parentId: row.parentId,
    body: row.status === 'removed' ? null : row.body,
    status: row.status as PastoralCommentStatus,
    isMine: row.personId === viewerPersonId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
  if (!opts?.includeModeration) return base;
  return {
    ...base,
    body: row.body,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
    moderationNote: row.moderationNote,
  };
}

export async function getContentEngagement(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const content = await assertPublishedVisible(ctx, contentId);
  const db = getDb();

  const reactionRows = content.reactionsEnabled
    ? await db
        .select({
          reactionCode: pastoralContentReactions.reactionCode,
          total: count(),
        })
        .from(pastoralContentReactions)
        .where(
          and(
            eq(pastoralContentReactions.churchId, ctx.churchId),
            eq(pastoralContentReactions.contentId, contentId),
            isNull(pastoralContentReactions.deletedAt),
          ),
        )
        .groupBy(pastoralContentReactions.reactionCode)
    : [];

  const [mine] = content.reactionsEnabled
    ? await db
        .select()
        .from(pastoralContentReactions)
        .where(
          and(
            eq(pastoralContentReactions.churchId, ctx.churchId),
            eq(pastoralContentReactions.contentId, contentId),
            eq(pastoralContentReactions.personId, personId),
            isNull(pastoralContentReactions.deletedAt),
          ),
        )
        .limit(1)
    : [];

  const counts = Object.fromEntries(
    PASTORAL_REACTION_CODES.map((code) => [code, 0]),
  ) as Record<PastoralReactionCode, number>;
  for (const row of reactionRows) {
    if ((PASTORAL_REACTION_CODES as readonly string[]).includes(row.reactionCode)) {
      counts[row.reactionCode as PastoralReactionCode] = Number(row.total);
    }
  }

  let comments: ReturnType<typeof mapComment>[] = [];
  if (content.commentsEnabled) {
    const commentRows = await db
      .select({
        comment: pastoralContentComments,
        displayName: people.displayName,
      })
      .from(pastoralContentComments)
      .leftJoin(people, eq(people.id, pastoralContentComments.personId))
      .where(
        and(
          eq(pastoralContentComments.churchId, ctx.churchId),
          eq(pastoralContentComments.contentId, contentId),
          isNull(pastoralContentComments.deletedAt),
          inArray(pastoralContentComments.status, ['visible', 'hidden']),
        ),
      )
      .orderBy(asc(pastoralContentComments.createdAt))
      .limit(200);

    comments = commentRows
      .filter((r) => {
        if (r.comment.status === 'visible') return true;
        // Author can still see their own hidden comment.
        return r.comment.personId === personId;
      })
      .filter((r) => {
        if (!r.comment.parentId) return true;
        if (!content.repliesEnabled && r.comment.personId !== personId) {
          return false;
        }
        return true;
      })
      .map((r) => mapComment(r.comment, r.displayName, personId));
  }

  return {
    reactionsEnabled: content.reactionsEnabled,
    commentsEnabled: content.commentsEnabled,
    repliesEnabled: content.repliesEnabled,
    shareEnabled: content.shareEnabled,
    reactions: {
      counts,
      mine: (mine?.reactionCode as PastoralReactionCode | undefined) ?? null,
    },
    comments,
  };
}

export type ReactionResponseView = 'summary' | 'full';

async function reactionSummary(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const [[totalRow], [mine]] = await Promise.all([
    db
      .select({ total: count() })
      .from(pastoralContentReactions)
      .where(
        and(
          eq(pastoralContentReactions.churchId, ctx.churchId),
          eq(pastoralContentReactions.contentId, contentId),
          isNull(pastoralContentReactions.deletedAt),
        ),
      ),
    db
      .select({ reactionCode: pastoralContentReactions.reactionCode })
      .from(pastoralContentReactions)
      .where(
        and(
          eq(pastoralContentReactions.churchId, ctx.churchId),
          eq(pastoralContentReactions.contentId, contentId),
          eq(pastoralContentReactions.personId, personId),
          isNull(pastoralContentReactions.deletedAt),
        ),
      )
      .limit(1),
  ]);
  return {
    reactionTotal: Number(totalRow?.total ?? 0),
    myReaction: (mine?.reactionCode as PastoralReactionCode | undefined) ?? null,
  };
}

export async function setReaction(
  ctx: Ctx,
  contentId: string,
  body: SetReactionBody,
  opts: { view?: ReactionResponseView } = {},
) {
  const personId = requirePersonId(ctx);
  const content = await assertPublishedVisible(ctx, contentId);
  if (!content.reactionsEnabled) {
    throw validationFailed(
      [
        {
          field: 'reactionCode',
          code: 'disabled',
          message: 'Reactions are disabled for this content.',
        },
      ],
      'Reactions disabled',
    );
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(pastoralContentReactions)
    .where(
      and(
        eq(pastoralContentReactions.churchId, ctx.churchId),
        eq(pastoralContentReactions.contentId, contentId),
        eq(pastoralContentReactions.personId, personId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(pastoralContentReactions)
      .set({
        reactionCode: body.reactionCode,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(pastoralContentReactions.id, existing.id));
  } else {
    await db.insert(pastoralContentReactions).values({
      id: newId(),
      churchId: ctx.churchId,
      contentId,
      personId,
      reactionCode: body.reactionCode,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
  if (opts.view === 'summary') {
    return reactionSummary(ctx, contentId);
  }
  return getContentEngagement(ctx, contentId);
}

export async function clearReaction(
  ctx: Ctx,
  contentId: string,
  opts: { view?: ReactionResponseView } = {},
) {
  const personId = requirePersonId(ctx);
  await assertPublishedVisible(ctx, contentId);
  const db = getDb();
  await db
    .update(pastoralContentReactions)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pastoralContentReactions.churchId, ctx.churchId),
        eq(pastoralContentReactions.contentId, contentId),
        eq(pastoralContentReactions.personId, personId),
        isNull(pastoralContentReactions.deletedAt),
      ),
    );
  if (opts.view === 'summary') {
    return reactionSummary(ctx, contentId);
  }
  return getContentEngagement(ctx, contentId);
}

export async function createComment(
  ctx: Ctx,
  contentId: string,
  body: CreateCommentBody,
) {
  const personId = requirePersonId(ctx);
  const content = await assertPublishedVisible(ctx, contentId);
  if (!content.commentsEnabled) {
    throw validationFailed(
      [
        {
          field: 'body',
          code: 'disabled',
          message: 'Comments are disabled for this content.',
        },
      ],
      'Comments disabled',
    );
  }
  if (body.parentId && !content.repliesEnabled) {
    throw validationFailed(
      [
        {
          field: 'parentId',
          code: 'disabled',
          message: 'Replies are disabled for this content.',
        },
      ],
      'Replies disabled',
    );
  }

  const db = getDb();

  if (body.parentId) {
    const [parent] = await db
      .select()
      .from(pastoralContentComments)
      .where(
        and(
          eq(pastoralContentComments.churchId, ctx.churchId),
          eq(pastoralContentComments.id, body.parentId),
          eq(pastoralContentComments.contentId, contentId),
          isNull(pastoralContentComments.deletedAt),
        ),
      )
      .limit(1);
    if (!parent || parent.status === 'removed') throw notFound();
    if (parent.parentId) {
      throw validationFailed(
        [
          {
            field: 'parentId',
            code: 'too_deep',
            message: 'Only one reply level is allowed.',
          },
        ],
        'Nested replies not allowed',
      );
    }
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(pastoralContentComments)
    .where(
      and(
        eq(pastoralContentComments.churchId, ctx.churchId),
        eq(pastoralContentComments.contentId, contentId),
        eq(pastoralContentComments.personId, personId),
        isNull(pastoralContentComments.deletedAt),
        sql`${pastoralContentComments.createdAt} > now() - interval '1 day'`,
      ),
    );
  if (Number(total) >= MAX_COMMENTS_PER_CONTENT) {
    throw rateLimited('Daily comment limit reached for this content.');
  }

  await db.insert(pastoralContentComments).values({
    id: newId(),
    churchId: ctx.churchId,
    contentId,
    personId,
    parentId: body.parentId ?? null,
    body: body.body,
    status: 'visible',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });

  return getContentEngagement(ctx, contentId);
}

export async function updateOwnComment(
  ctx: Ctx,
  contentId: string,
  commentId: string,
  body: UpdateCommentBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedVisible(ctx, contentId);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentComments)
    .where(
      and(
        eq(pastoralContentComments.churchId, ctx.churchId),
        eq(pastoralContentComments.contentId, contentId),
        eq(pastoralContentComments.id, commentId),
        isNull(pastoralContentComments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.personId !== personId) throw forbidden();
  if (row.status !== 'visible') {
    throw conflict('Only visible comments can be edited.');
  }

  await db
    .update(pastoralContentComments)
    .set({
      body: body.body,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentComments.id, commentId));

  return getContentEngagement(ctx, contentId);
}

export async function deleteOwnComment(
  ctx: Ctx,
  contentId: string,
  commentId: string,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedVisible(ctx, contentId);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentComments)
    .where(
      and(
        eq(pastoralContentComments.churchId, ctx.churchId),
        eq(pastoralContentComments.contentId, contentId),
        eq(pastoralContentComments.id, commentId),
        isNull(pastoralContentComments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.personId !== personId) throw forbidden();

  await db
    .update(pastoralContentComments)
    .set({
      deletedAt: new Date(),
      status: 'removed',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentComments.id, commentId));

  return getContentEngagement(ctx, contentId);
}

export async function reportComment(
  ctx: Ctx,
  contentId: string,
  commentId: string,
  body: ReportCommentBody,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedVisible(ctx, contentId);
  const db = getDb();
  const [comment] = await db
    .select()
    .from(pastoralContentComments)
    .where(
      and(
        eq(pastoralContentComments.churchId, ctx.churchId),
        eq(pastoralContentComments.contentId, contentId),
        eq(pastoralContentComments.id, commentId),
        isNull(pastoralContentComments.deletedAt),
      ),
    )
    .limit(1);
  if (!comment || comment.status === 'removed') throw notFound();
  if (comment.personId === personId) {
    throw validationFailed(
      [
        {
          field: 'reason',
          code: 'own_comment',
          message: 'You cannot report your own comment.',
        },
      ],
      'Cannot report own comment',
    );
  }

  const [existing] = await db
    .select()
    .from(pastoralContentCommentReports)
    .where(
      and(
        eq(pastoralContentCommentReports.churchId, ctx.churchId),
        eq(pastoralContentCommentReports.commentId, commentId),
        eq(pastoralContentCommentReports.reporterPersonId, personId),
      ),
    )
    .limit(1);

  if (existing && existing.status === 'open') {
    throw conflict('You already reported this comment.');
  }

  if (existing) {
    await db
      .update(pastoralContentCommentReports)
      .set({
        reason: body.reason,
        status: 'open',
        resolvedBy: null,
        resolvedAt: null,
        resolutionNote: null,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(eq(pastoralContentCommentReports.id, existing.id));
  } else {
    await db.insert(pastoralContentCommentReports).values({
      id: newId(),
      churchId: ctx.churchId,
      commentId,
      reporterPersonId: personId,
      reason: body.reason,
      status: 'open',
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }

  return { reported: true };
}

async function applyCommentModeration(
  ctx: Ctx,
  commentId: string,
  action: 'hide' | 'restore' | 'remove',
  note?: string,
) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentComments)
    .where(
      and(
        eq(pastoralContentComments.churchId, ctx.churchId),
        eq(pastoralContentComments.id, commentId),
        isNull(pastoralContentComments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();

  const nextStatus: PastoralCommentStatus =
    action === 'hide' ? 'hidden' : action === 'restore' ? 'visible' : 'removed';

  await db
    .update(pastoralContentComments)
    .set({
      status: nextStatus,
      moderatedBy: ctx.actor.userAccountId,
      moderatedAt: new Date(),
      moderationNote: note?.trim() || null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
      ...(action === 'remove' ? { deletedAt: new Date() } : {}),
    })
    .where(eq(pastoralContentComments.id, commentId));

  return row;
}

export async function moderateComment(
  ctx: Ctx,
  commentId: string,
  body: ModerateCommentBody,
) {
  assertCanModeratePastoralContent(ctx);
  await applyCommentModeration(ctx, commentId, body.action, body.note);
  return { ok: true, action: body.action };
}

export async function listModerationQueue(ctx: Ctx, query: ListReportsQuery) {
  assertCanModeratePastoralContent(ctx);
  const db = getDb();
  const reporter = alias(people, 'report_reporter');
  const author = alias(people, 'comment_author');

  const rows = await db
    .select({
      report: pastoralContentCommentReports,
      comment: pastoralContentComments,
      reporterName: reporter.displayName,
      authorName: author.displayName,
      contentTitle: pastoralContents.title,
    })
    .from(pastoralContentCommentReports)
    .innerJoin(
      pastoralContentComments,
      eq(pastoralContentComments.id, pastoralContentCommentReports.commentId),
    )
    .innerJoin(
      pastoralContents,
      eq(pastoralContents.id, pastoralContentComments.contentId),
    )
    .leftJoin(
      reporter,
      eq(reporter.id, pastoralContentCommentReports.reporterPersonId),
    )
    .leftJoin(author, eq(author.id, pastoralContentComments.personId))
    .where(
      and(
        eq(pastoralContentCommentReports.churchId, ctx.churchId),
        eq(pastoralContentCommentReports.status, query.status),
        isNull(pastoralContentCommentReports.deletedAt),
      ),
    )
    .orderBy(desc(pastoralContentCommentReports.createdAt))
    .limit(query.limit);

  return rows.map((r) => ({
    id: r.report.id,
    status: r.report.status as PastoralReportStatus,
    reason: r.report.reason,
    createdAt: r.report.createdAt.toISOString(),
    reporter: {
      personId: r.report.reporterPersonId,
      displayName: r.reporterName ?? 'Member',
    },
    comment: {
      id: r.comment.id,
      contentId: r.comment.contentId,
      contentTitle: r.contentTitle,
      body: r.comment.body,
      status: r.comment.status as PastoralCommentStatus,
      authorDisplayName: r.authorName ?? 'Member',
      createdAt: r.comment.createdAt.toISOString(),
    },
    resolutionNote: r.report.resolutionNote,
    resolvedAt: r.report.resolvedAt?.toISOString() ?? null,
  }));
}

export async function resolveReport(
  ctx: Ctx,
  reportId: string,
  body: ResolveReportBody,
) {
  assertCanModeratePastoralContent(ctx);
  const db = getDb();
  const [report] = await db
    .select()
    .from(pastoralContentCommentReports)
    .where(
      and(
        eq(pastoralContentCommentReports.churchId, ctx.churchId),
        eq(pastoralContentCommentReports.id, reportId),
        isNull(pastoralContentCommentReports.deletedAt),
      ),
    )
    .limit(1);
  if (!report) throw notFound();
  if (report.status !== 'open') {
    throw conflict('Report is already closed.');
  }

  if (body.commentAction) {
    await applyCommentModeration(
      ctx,
      report.commentId,
      body.commentAction,
      body.note,
    );
  }

  const nextStatus: PastoralReportStatus =
    body.action === 'resolve' ? 'resolved' : 'dismissed';

  await db
    .update(pastoralContentCommentReports)
    .set({
      status: nextStatus,
      resolvedBy: ctx.actor.userAccountId,
      resolvedAt: new Date(),
      resolutionNote: body.note?.trim() || null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentCommentReports.id, reportId));

  return { ok: true, status: nextStatus };
}
