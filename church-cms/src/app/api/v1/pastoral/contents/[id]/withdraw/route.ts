import { withApiHandler, jsonOk } from '@/platform/http';
import { withdrawPastoralContent } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await withdrawPastoralContent(ctx, id), ctx.requestId);
});
