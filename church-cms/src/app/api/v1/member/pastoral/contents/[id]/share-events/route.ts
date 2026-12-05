import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  recordPastoralShareEvent,
  recordPastoralShareEventBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, recordPastoralShareEventBodySchema);
  return jsonOk(await recordPastoralShareEvent(ctx, id, body), ctx.requestId);
});
