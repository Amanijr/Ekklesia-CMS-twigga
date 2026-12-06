import { withApiHandler, jsonOk } from '@/platform/http';
import { getPastoralAnalyticsOverview } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getPastoralAnalyticsOverview(ctx), ctx.requestId);
});
