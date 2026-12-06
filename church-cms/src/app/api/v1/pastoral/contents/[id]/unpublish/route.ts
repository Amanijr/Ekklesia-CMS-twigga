import { withApiHandler, jsonOk } from '@/platform/http';
import { unpublishPastoralContent } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await unpublishPastoralContent(ctx, id), ctx.requestId);
});
