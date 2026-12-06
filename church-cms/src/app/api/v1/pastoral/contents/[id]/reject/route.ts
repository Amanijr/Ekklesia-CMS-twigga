import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  rejectPastoralContent,
  rejectPastoralContentBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, rejectPastoralContentBodySchema);
  return jsonOk(await rejectPastoralContent(ctx, id, body.note), ctx.requestId);
});
