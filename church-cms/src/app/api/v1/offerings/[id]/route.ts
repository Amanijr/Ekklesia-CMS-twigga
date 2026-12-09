import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { updateOffering, updateOfferingBodySchema } from '@/modules/finance';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateOfferingBodySchema);
  return jsonOk(await updateOffering(ctx, id, body), ctx.requestId);
});
