import { withApiHandler, jsonOk } from '@/platform/http';
import { listPastoralContentVersions } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await listPastoralContentVersions(ctx, id);
  return jsonOk(result, ctx.requestId);
});
