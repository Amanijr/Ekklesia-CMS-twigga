import { withApiHandler, jsonOk } from '@/platform/http';
import { cancelServiceRequest } from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await cancelServiceRequest(ctx, id), ctx.requestId);
});
