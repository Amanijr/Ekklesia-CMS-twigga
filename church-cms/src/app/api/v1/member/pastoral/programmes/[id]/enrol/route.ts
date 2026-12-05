import { withApiHandler, jsonOk } from '@/platform/http';
import { enrolInProgramme } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await enrolInProgramme(ctx, id), ctx.requestId);
});
