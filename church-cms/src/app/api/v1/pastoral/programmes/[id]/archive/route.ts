import { withApiHandler, jsonOk } from '@/platform/http';
import { archiveProgramme } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await archiveProgramme(ctx, id), ctx.requestId);
});
