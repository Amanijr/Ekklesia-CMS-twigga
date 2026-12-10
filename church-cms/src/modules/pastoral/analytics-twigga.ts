import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import { listShareEventsTwigga } from './share-twigga';

async function docs(ctx: Ctx, collection: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => r.fields)
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

function countBy(
  rows: Record<string, unknown>[],
  key: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const value = String(row[key] ?? '');
    if (!value) continue;
    out[value] = (out[value] ?? 0) + 1;
  }
  return out;
}

/** Aggregate-only pastoral analytics from Document DB. No person identifiers. */
export async function getPastoralAnalyticsOverviewTwigga(ctx: Ctx) {
  const [
    contents,
    reactions,
    comments,
    reports,
    notices,
    series,
    shares,
  ] = await Promise.all([
    docs(ctx, 'pastoral_contents'),
    docs(ctx, 'pastoral_content_reactions'),
    docs(ctx, 'pastoral_content_comments'),
    docs(ctx, 'pastoral_content_comment_reports'),
    docs(ctx, 'pastoral_publication_notices'),
    docs(ctx, 'pastoral_content_series'),
    listShareEventsTwigga(ctx),
  ]);

  const byStatus = countBy(contents, 'status');
  const published = contents.filter((c) => c.status === 'published');

  return {
    generatedAt: new Date().toISOString(),
    privacy: {
      excludesPersonActivity: true,
      excludesReflections: true,
      excludesBookmarks: true,
      excludesProgrammeEnrolments: true,
    },
    content: {
      byStatus,
      publishedByType: countBy(published, 'contentType'),
      publishedTotal: published.length,
    },
    engagement: {
      reactionsByCode: countBy(reactions, 'reactionCode'),
      commentsByStatus: countBy(comments, 'status'),
      openReports: reports.filter((r) => r.status === 'open').length,
      sharesByChannel: countBy(shares, 'channel'),
    },
    programmes: {
      byStatus: countBy(series, 'status'),
    },
    notifications: {
      publicationNotices: notices.length,
    },
    note: 'Totals only — no member-identifying activity is included.',
  };
}
