import { withApiHandler, jsonOk } from '@/platform/http';
import { publishPastoralContent } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await publishPastoralContent(ctx, id), ctx.requestId);
});
