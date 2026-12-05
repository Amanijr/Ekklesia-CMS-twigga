import { withApiHandler, jsonOk } from '@/platform/http';
import { getPastoralUploadSession } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const session = await getPastoralUploadSession(ctx, id);
  return jsonOk(session, ctx.requestId);
});
