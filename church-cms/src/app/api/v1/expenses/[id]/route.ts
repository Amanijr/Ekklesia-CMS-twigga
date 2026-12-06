import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { updateExpense, updateExpenseBodySchema } from '@/modules/governance';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateExpenseBodySchema);
  return jsonOk(await updateExpense(ctx, id, body), ctx.requestId);
});
