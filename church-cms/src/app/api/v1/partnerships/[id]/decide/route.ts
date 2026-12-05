import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { decidePartnership, decidePartnershipBodySchema } from '@/modules/partnerships';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decidePartnershipBodySchema);
  const row = await decidePartnership(ctx, id, body);
  return jsonOk(row, ctx.requestId);
});
