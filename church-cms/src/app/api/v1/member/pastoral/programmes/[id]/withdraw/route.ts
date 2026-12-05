import { withApiHandler, jsonOk } from '@/platform/http';
import { withdrawFromProgramme } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await withdrawFromProgramme(ctx, id), ctx.requestId);
});
