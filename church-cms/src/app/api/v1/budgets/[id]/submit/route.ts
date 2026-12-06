import { withApiHandler, jsonOk } from '@/platform/http';
import { submitBudget } from '@/modules/governance';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await submitBudget(ctx, id);
  return jsonOk(result, ctx.requestId);
});
