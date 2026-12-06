import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { offerSlotsBodySchema, offerServiceSlots } from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, offerSlotsBodySchema);
  return jsonOk(await offerServiceSlots(ctx, id, body), ctx.requestId);
});
