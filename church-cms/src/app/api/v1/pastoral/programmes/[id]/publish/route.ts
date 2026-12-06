import { withApiHandler, jsonOk } from '@/platform/http';
import { publishProgramme } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await publishProgramme(ctx, id), ctx.requestId);
});
