import { withApiHandler, jsonOk } from '@/platform/http';
import { completeAidAfterExpense } from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await completeAidAfterExpense(ctx, id), ctx.requestId);
});
