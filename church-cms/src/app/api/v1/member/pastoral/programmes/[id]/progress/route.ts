import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  completeProgrammeDay,
  completeProgrammeDayBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, completeProgrammeDayBodySchema);
  return jsonOk(await completeProgrammeDay(ctx, id, body), ctx.requestId);
});
