import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  updateChurchVenue,
  updateVenueBodySchema,
} from '@/modules/pastoral/venues';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateVenueBodySchema);
  return jsonOk(await updateChurchVenue(ctx, id, body), ctx.requestId);
});
