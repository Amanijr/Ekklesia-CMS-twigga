import { withApiHandler, jsonOk } from '@/platform/http';
import { revokeMySession } from '@/platform/auth';

export const DELETE = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await revokeMySession(ctx, request, id);
  return jsonOk(result, ctx.requestId);
});
