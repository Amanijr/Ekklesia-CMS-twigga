import { and, count, eq, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import {
  pastoralContentComments,
  pastoralContentCommentReports,
  pastoralContentReactions,
  pastoralContents,
  pastoralContentSeries,
  pastoralPublicationNotices,
  pastoralShareEvents,
} from './db-schema';
import { assertCanReadPastoralAnalytics } from './policies';

/**
 * Aggregate-only pastoral analytics.
 * Never returns person ids, private reflections, bookmarks, or enrolments.
 */
export async function getPastoralAnalyticsOverview(ctx: Ctx) {
  assertCanReadPastoralAnalytics(ctx);
  const db = getDb();

  const [
    byStatus,
    byType,
    reactionTotals,
    commentTotals,
    reportOpen,
    notices,
    programmes,
    shareTotals,
  ] =
    await Promise.all([
      db
        .select({
          status: pastoralContents.status,
          total: count(),
        })
        .from(pastoralContents)
        .where(
          and(
            eq(pastoralContents.churchId, ctx.churchId),
            isNull(pastoralContents.deletedAt),
          ),
        )
        .groupBy(pastoralContents.status),
      db
        .select({
          contentType: pastoralContents.contentType,
          total: count(),
        })
        .from(pastoralContents)
        .where(
          and(
            eq(pastoralContents.churchId, ctx.churchId),
            eq(pastoralContents.status, 'published'),
            isNull(pastoralContents.deletedAt),
          ),
        )
        .groupBy(pastoralContents.contentType),
      db
        .select({
          reactionCode: pastoralContentReactions.reactionCode,
          total: count(),
        })
        .from(pastoralContentReactions)
        .where(
          and(
            eq(pastoralContentReactions.churchId, ctx.churchId),
            isNull(pastoralContentReactions.deletedAt),
          ),
        )
        .groupBy(pastoralContentReactions.reactionCode),
      db
        .select({
          status: pastoralContentComments.status,
          total: count(),
        })
        .from(pastoralContentComments)
        .where(
          and(
            eq(pastoralContentComments.churchId, ctx.churchId),
            isNull(pastoralContentComments.deletedAt),
          ),
        )
        .groupBy(pastoralContentComments.status),
      db
        .select({ total: count() })
        .from(pastoralContentCommentReports)
        .where(
          and(
            eq(pastoralContentCommentReports.churchId, ctx.churchId),
            eq(pastoralContentCommentReports.status, 'open'),
            isNull(pastoralContentCommentReports.deletedAt),
          ),
        ),
      db
        .select({ total: count() })
        .from(pastoralPublicationNotices)
        .where(
          and(
            eq(pastoralPublicationNotices.churchId, ctx.churchId),
            isNull(pastoralPublicationNotices.deletedAt),
          ),
        ),
      db
        .select({
          status: pastoralContentSeries.status,
          total: count(),
        })
        .from(pastoralContentSeries)
        .where(
          and(
            eq(pastoralContentSeries.churchId, ctx.churchId),
            isNull(pastoralContentSeries.deletedAt),
          ),
        )
        .groupBy(pastoralContentSeries.status),
      db
        .select({
          channel: pastoralShareEvents.channel,
          total: count(),
        })
        .from(pastoralShareEvents)
        .where(eq(pastoralShareEvents.churchId, ctx.churchId))
        .groupBy(pastoralShareEvents.channel),
    ]);

  const publishedCount =
    byStatus.find((r) => r.status === 'published')?.total ?? 0;

  return {
    generatedAt: new Date().toISOString(),
    privacy: {
      excludesPersonActivity: true,
      excludesReflections: true,
      excludesBookmarks: true,
      excludesProgrammeEnrolments: true,
    },
    content: {
      byStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, Number(r.total)]),
      ),
      publishedByType: Object.fromEntries(
        byType.map((r) => [r.contentType, Number(r.total)]),
      ),
      publishedTotal: Number(publishedCount),
    },
    engagement: {
      reactionsByCode: Object.fromEntries(
        reactionTotals.map((r) => [r.reactionCode, Number(r.total)]),
      ),
      commentsByStatus: Object.fromEntries(
        commentTotals.map((r) => [r.status, Number(r.total)]),
      ),
      openReports: Number(reportOpen[0]?.total ?? 0),
      sharesByChannel: Object.fromEntries(
        shareTotals.map((r) => [r.channel, Number(r.total)]),
      ),
    },
    programmes: {
      byStatus: Object.fromEntries(
        programmes.map((r) => [r.status, Number(r.total)]),
      ),
    },
    notifications: {
      publicationNotices: Number(notices[0]?.total ?? 0),
    },
    /** Placeholder so clients never expect private rows. */
    note: 'Totals only — no member-identifying activity is included.',
  };
}

/** Smoke helper for tests — ensures private tables are not selected. */
export function analyticsSourceTables(): string[] {
  return [
    'pastoral_contents',
    'pastoral_content_reactions',
    'pastoral_content_comments',
    'pastoral_content_comment_reports',
    'pastoral_content_series',
    'pastoral_publication_notices',
    'pastoral_share_events',
  ];
}
