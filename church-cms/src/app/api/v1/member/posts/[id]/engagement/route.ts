import { withApiHandler, jsonOk } from '@/platform/http';
import { getMemberPostEngagement } from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getMemberPostEngagement(ctx, id), ctx.requestId);
});
