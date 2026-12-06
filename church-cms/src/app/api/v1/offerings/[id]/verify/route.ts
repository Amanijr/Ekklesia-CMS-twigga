import { withApiHandler, parseOptionalJsonBody, jsonOk } from '@/platform/http';
import { verifyOffering, verifyOfferingBodySchema } from '@/modules/finance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseOptionalJsonBody(request, verifyOfferingBodySchema);
  const offering = await verifyOffering(ctx, id, body);
  return jsonOk(offering, ctx.requestId);
});
