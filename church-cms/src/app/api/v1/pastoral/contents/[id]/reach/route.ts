import { withApiHandler, jsonOk } from '@/platform/http';
import { estimatePastoralReach } from '@/modules/pastoral/reach';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await estimatePastoralReach(ctx, id), ctx.requestId);
});
