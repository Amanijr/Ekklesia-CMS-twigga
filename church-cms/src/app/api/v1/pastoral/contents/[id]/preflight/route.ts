import { withApiHandler, jsonOk } from '@/platform/http';
import { runPastoralPreflight } from '@/modules/pastoral/preflight';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await runPastoralPreflight(ctx, id), ctx.requestId);
});
