import { withApiHandler, jsonOk } from '@/platform/http';
import { getPublishedPastoralForMember } from '@/modules/pastoral';

/** Member read of a published pastoral content item. */
export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getPublishedPastoralForMember(ctx, id), ctx.requestId);
});
