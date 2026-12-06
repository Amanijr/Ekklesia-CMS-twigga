import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { rejectOffering, rejectOfferingBodySchema } from '@/modules/finance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, rejectOfferingBodySchema);
  const offering = await rejectOffering(ctx, id, body);
  return jsonOk(offering, ctx.requestId);
});
