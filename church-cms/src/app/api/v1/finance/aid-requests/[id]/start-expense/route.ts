import { withApiHandler, jsonOk } from '@/platform/http';
import { startAidExpense } from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await startAidExpense(ctx, id), ctx.requestId);
});
