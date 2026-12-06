import { withApiHandler, jsonOk } from '@/platform/http';
import { getAccountTransfer } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const transfer = await getAccountTransfer(ctx, id);
  return jsonOk(transfer, ctx.requestId);
});
