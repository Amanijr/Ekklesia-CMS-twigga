import type { Ctx } from '@/platform/auth';
import { assertCanReadPastoralAnalytics } from './policies';

/**
 * Aggregate-only pastoral analytics.
 * Never returns person ids, private reflections, bookmarks, or enrolments.
 */
export async function getPastoralAnalyticsOverview(ctx: Ctx) {
  assertCanReadPastoralAnalytics(ctx);
  
    const { getPastoralAnalyticsOverviewTwigga } = await import(
      './analytics-twigga'
    );
    return getPastoralAnalyticsOverviewTwigga(ctx);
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
