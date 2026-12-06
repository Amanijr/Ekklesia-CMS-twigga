import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  schedulePastoralContent,
  schedulePastoralContentBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, schedulePastoralContentBodySchema);
  return jsonOk(await schedulePastoralContent(ctx, id, body), ctx.requestId);
});
