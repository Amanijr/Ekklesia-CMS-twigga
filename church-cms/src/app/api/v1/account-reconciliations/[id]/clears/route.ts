import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  setReconciliationClears,
  setReconciliationClearsBodySchema,
} from '@/modules/finance';

export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, setReconciliationClearsBodySchema);
  const recon = await setReconciliationClears(ctx, id, body);
  return jsonOk(recon, ctx.requestId);
});
