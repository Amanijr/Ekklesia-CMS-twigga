import { withApiHandler, jsonOk } from '@/platform/http';
import { markPastoralNoticeRead } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await markPastoralNoticeRead(ctx, id), ctx.requestId);
});
