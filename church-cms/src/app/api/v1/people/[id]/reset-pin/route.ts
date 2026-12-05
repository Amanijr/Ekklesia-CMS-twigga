import { withApiHandler, jsonOk } from '@/platform/http';
import { resetPersonPin } from '@/modules/people';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await resetPersonPin(ctx, id);
  return jsonOk(result, ctx.requestId);
});
