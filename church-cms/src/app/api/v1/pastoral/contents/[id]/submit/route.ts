import { withApiHandler, jsonOk } from '@/platform/http';
import { submitPastoralContent } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await submitPastoralContent(ctx, id), ctx.requestId);
});
