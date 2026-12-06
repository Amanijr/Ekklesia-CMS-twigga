import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  pickSlotBodySchema,
  pickServiceSlot,
} from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, pickSlotBodySchema);
  return jsonOk(await pickServiceSlot(ctx, id, body), ctx.requestId);
});
