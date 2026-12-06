import { withApiHandler, jsonOk } from '@/platform/http';
import { cancelAccountReconciliation } from '@/modules/finance';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const recon = await cancelAccountReconciliation(ctx, id);
  return jsonOk(recon, ctx.requestId);
});