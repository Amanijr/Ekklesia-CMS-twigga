import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  getMemberContentActivity,
  upsertProgress,
  upsertProgressBodySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getMemberContentActivity(ctx, id), ctx.requestId);
});

/** Upsert private reading/listening progress. */
export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, upsertProgressBodySchema);
  return jsonOk(await upsertProgress(ctx, id, body), ctx.requestId);
});
