import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  liveEditPastoralContent,
  liveEditPastoralContentBodySchema,
} from '@/modules/pastoral';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, liveEditPastoralContentBodySchema);
  return jsonOk(await liveEditPastoralContent(ctx, id, body), ctx.requestId);
});
