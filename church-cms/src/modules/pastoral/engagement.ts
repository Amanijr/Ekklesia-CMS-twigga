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
import {
  PASTORAL_REACTION_CODES,
  PASTORAL_REPORT_STATUSES,
  type PastoralCommentStatus,
  type PastoralReactionCode,
  type PastoralReportStatus,
} from './constants';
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

type CommentRow = {
  id: string;
  contentId: string;
  personId: string;
  parentId: string | null;
  body: string;
  status: string;
  moderatedAt: Date | null;
  moderationNote: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function mapComment(
  row: CommentRow,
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
  const tw = await import('./leftovers-twigga');
  const counts = Object.fromEntries(
    PASTORAL_REACTION_CODES.map((code) => [code, 0]),
  ) as Record<PastoralReactionCode, number>;
  let mine: string | null = null;
  if (content.reactionsEnabled) {
    const reactions = await tw.listReactionsTwigga(ctx, contentId);
    for (const row of reactions) {
      const code = String(row.reactionCode);
      if ((PASTORAL_REACTION_CODES as readonly string[]).includes(code)) {
        counts[code as PastoralReactionCode] += 1;
      }
      if (String(row.personId) === personId) mine = code;
    }
  }
  let comments: ReturnType<typeof mapComment>[] = [];
  if (content.commentsEnabled) {
    const rows = await tw.listCommentsTwigga(ctx, contentId);
    const visible = rows
      .filter((r) => !r.deletedAt)
      .filter((r) => r.status === 'visible' || r.status === 'hidden')
      .filter((r) => {
        if (r.status === 'visible') return true;
        return String(r.personId) === personId;
      })
      .filter((r) => {
        if (!r.parentId) return true;
        if (!content.repliesEnabled && String(r.personId) !== personId) {
          return false;
        }
        return true;
      })
      .slice(0, 200);
    comments = [];
    for (const row of visible) {
      const displayName = await tw.displayNameTwigga(ctx, String(row.personId));
      comments.push(
        mapComment(
          {
            id: String(row.id),
            contentId,
            personId: String(row.personId),
            parentId: typeof row.parentId === 'string' ? row.parentId : null,
            body: String(row.body ?? ''),
            status: String(row.status ?? 'visible'),
            moderatedAt: row.moderatedAt
              ? new Date(String(row.moderatedAt))
              : null,
            moderationNote:
              typeof row.moderationNote === 'string' ? row.moderationNote : null,
            createdAt: new Date(String(row.createdAt)),
            updatedAt: new Date(String(row.updatedAt)),
          },
          displayName,
          personId,
        ),
      );
    }
  }
  return {
    reactionsEnabled: content.reactionsEnabled,
    commentsEnabled: content.commentsEnabled,
    repliesEnabled: content.repliesEnabled,
    shareEnabled: content.shareEnabled,
    reactions: {
      counts,
      mine: (mine as PastoralReactionCode | null) ?? null,
    },
    comments,
  };
}

export type ReactionResponseView = 'summary' | 'full';

async function reactionSummary(ctx: Ctx, contentId: string) {
  const personId = requirePersonId(ctx);
  const tw = await import('./leftovers-twigga');
  const reactions = await tw.listReactionsTwigga(ctx, contentId);
  const mine = reactions.find((r) => String(r.personId) === personId);
  return {
    reactionTotal: reactions.length,
    myReaction:
      (mine?.reactionCode as PastoralReactionCode | undefined) ?? null,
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
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.findReactionTwigga(ctx, contentId, personId);
    const now = new Date().toISOString();
    await tw.saveReactionTwigga(ctx, {
      ...(existing ?? {}),
      id: existing ? String(existing.id) : `${contentId}_${personId}`,
      churchId: ctx.churchId,
      contentId,
      personId,
      reactionCode: body.reactionCode,
      deletedAt: null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      createdBy: existing?.createdBy ?? ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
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
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.findReactionTwigga(ctx, contentId, personId);
    if (existing && !existing.deletedAt) {
      await tw.saveReactionTwigga(ctx, {
        ...existing,
        deletedAt: new Date().toISOString(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date().toISOString(),
      });
    }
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

  
    const tw = await import('./leftovers-twigga');
    if (body.parentId) {
      const parent = await tw.getCommentTwigga(ctx, body.parentId);
      if (
        !parent ||
        parent.deletedAt ||
        String(parent.contentId) !== contentId ||
        parent.status === 'removed'
      ) {
        throw notFound();
      }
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
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const mine = (await tw.listCommentsTwigga(ctx, contentId)).filter(
      (c) =>
        !c.deletedAt &&
        String(c.personId) === personId &&
        new Date(String(c.createdAt)).getTime() > since,
    );
    if (mine.length >= MAX_COMMENTS_PER_CONTENT) {
      throw rateLimited('Daily comment limit reached for this content.');
    }
    const now = new Date().toISOString();
    await tw.saveCommentTwigga(ctx, {
      id: newId(),
      churchId: ctx.churchId,
      contentId,
      personId,
      parentId: body.parentId ?? null,
      body: body.body,
      status: 'visible',
      moderatedAt: null,
      moderationNote: null,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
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
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getCommentTwigga(ctx, commentId);
    if (!row || row.deletedAt || String(row.contentId) !== contentId) {
      throw notFound();
    }
    if (String(row.personId) !== personId) throw forbidden();
    if (row.status !== 'visible') {
      throw conflict('Only visible comments can be edited.');
    }
    await tw.saveCommentTwigga(ctx, {
      ...row,
      body: body.body,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date().toISOString(),
    });
    return getContentEngagement(ctx, contentId);
}

export async function deleteOwnComment(
  ctx: Ctx,
  contentId: string,
  commentId: string,
) {
  const personId = requirePersonId(ctx);
  await assertPublishedVisible(ctx, contentId);
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getCommentTwigga(ctx, commentId);
    if (!row || row.deletedAt || String(row.contentId) !== contentId) {
      throw notFound();
    }
    if (String(row.personId) !== personId) throw forbidden();
    await tw.saveCommentTwigga(ctx, {
      ...row,
      deletedAt: new Date().toISOString(),
      status: 'removed',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date().toISOString(),
    });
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
  const tw = await import('./leftovers-twigga');
  const comment = await tw.getCommentTwigga(ctx, commentId);
  if (
    !comment ||
    comment.deletedAt ||
    String(comment.contentId) !== contentId ||
    comment.status === 'removed'
  ) {
    throw notFound();
  }
  if (String(comment.personId) === personId) {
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
  const existing = (await tw.listReportsTwigga(ctx)).find(
    (r) =>
      String(r.commentId) === commentId &&
      String(r.reporterPersonId) === personId,
  );
  if (existing && existing.status === 'open') {
    throw conflict('You already reported this comment.');
  }
  const now = new Date().toISOString();
  if (existing) {
    await tw.saveReportTwigga(ctx, {
      ...existing,
      reason: body.reason,
      status: 'open',
      resolvedBy: null,
      resolvedAt: null,
      resolutionNote: null,
      deletedAt: null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    });
  } else {
    await tw.saveReportTwigga(ctx, {
      id: newId(),
      churchId: ctx.churchId,
      commentId,
      reporterPersonId: personId,
      reason: body.reason,
      status: 'open',
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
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
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getCommentTwigga(ctx, commentId);
    if (!row || row.deletedAt) throw notFound();
    const nextStatus: PastoralCommentStatus =
      action === 'hide' ? 'hidden' : action === 'restore' ? 'visible' : 'removed';
    const now = new Date().toISOString();
    await tw.saveCommentTwigga(ctx, {
      ...row,
      status: nextStatus,
      moderatedBy: ctx.actor.userAccountId,
      moderatedAt: now,
      moderationNote: note?.trim() || null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
      ...(action === 'remove' ? { deletedAt: now } : {}),
    });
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
  
    const tw = await import('./leftovers-twigga');
    const { getPastoralContentTwigga } = await import('./repository-twigga');
    const reports = (await tw.listReportsTwigga(ctx))
      .filter((r) => String(r.status) === query.status)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, query.limit);
    const out = [];
    for (const report of reports) {
      const comment = await tw.getCommentTwigga(ctx, String(report.commentId));
      if (!comment) continue;
      const content = await getPastoralContentTwigga(
        ctx,
        String(comment.contentId),
      );
      const reporterName = await tw.displayNameTwigga(
        ctx,
        String(report.reporterPersonId),
      );
      const authorName = await tw.displayNameTwigga(
        ctx,
        String(comment.personId),
      );
      out.push({
        id: String(report.id),
        status: String(report.status) as PastoralReportStatus,
        reason: String(report.reason ?? ''),
        createdAt: new Date(String(report.createdAt)).toISOString(),
        reporter: {
          personId: String(report.reporterPersonId),
          displayName: reporterName ?? 'Member',
        },
        comment: {
          id: String(comment.id),
          contentId: String(comment.contentId),
          contentTitle: content?.title ?? '',
          body: String(comment.body ?? ''),
          status: String(comment.status) as PastoralCommentStatus,
          authorDisplayName: authorName ?? 'Member',
          createdAt: new Date(String(comment.createdAt)).toISOString(),
        },
        resolutionNote:
          typeof report.resolutionNote === 'string' ? report.resolutionNote : null,
        resolvedAt: report.resolvedAt
          ? new Date(String(report.resolvedAt)).toISOString()
          : null,
      });
    }
    return out;
}

export async function resolveReport(
  ctx: Ctx,
  reportId: string,
  body: ResolveReportBody,
) {
  assertCanModeratePastoralContent(ctx);
  const tw = await import('./leftovers-twigga');
  const report = await tw.getReportTwigga(ctx, reportId);
  if (!report) throw notFound();
  if (report.status !== 'open') {
    throw conflict('Report is already closed.');
  }
  if (body.commentAction) {
    await applyCommentModeration(
      ctx,
      String(report.commentId),
      body.commentAction,
      body.note,
    );
  }
  const nextStatus: PastoralReportStatus =
    body.action === 'resolve' ? 'resolved' : 'dismissed';
  await tw.saveReportTwigga(ctx, {
    ...report,
    status: nextStatus,
    resolvedBy: ctx.actor.userAccountId,
    resolvedAt: new Date().toISOString(),
    resolutionNote: body.note?.trim() || null,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date().toISOString(),
  });
  return { ok: true, status: nextStatus };
}
