import { withApiHandler, jsonOk } from '@/platform/http';
import { getPublishedProgrammeForMember } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getPublishedProgrammeForMember(ctx, id), ctx.requestId);
});
