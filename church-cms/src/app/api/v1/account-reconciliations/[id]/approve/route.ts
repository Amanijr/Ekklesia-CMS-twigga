import { withApiHandler, jsonOk } from '@/platform/http';
import { approveAccountReconciliation } from '@/modules/finance/bank-import';
import { toAccountReconciliationResponse } from '@/modules/finance/mappers';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const row = await approveAccountReconciliation(ctx, id);
  if (!row) {
    return jsonOk(null, ctx.requestId);
  }
  return jsonOk(toAccountReconciliationResponse(row), ctx.requestId);
});
