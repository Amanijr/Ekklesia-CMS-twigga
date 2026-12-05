import { withApiHandler, jsonOk } from '@/platform/http';
import { getAccountReconciliation } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const recon = await getAccountReconciliation(ctx, id);
  return jsonOk(recon, ctx.requestId);
});
