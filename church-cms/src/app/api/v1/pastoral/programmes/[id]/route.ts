import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  getProgramme,
  updateProgramme,
  updateProgrammeBodySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getProgramme(ctx, id), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateProgrammeBodySchema);
  return jsonOk(await updateProgramme(ctx, id, body), ctx.requestId);
});
