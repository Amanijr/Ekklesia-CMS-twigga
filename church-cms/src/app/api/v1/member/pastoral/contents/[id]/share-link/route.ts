import { withApiHandler, jsonOk } from '@/platform/http';
import { resolvePastoralShareLink } from '@/modules/pastoral';

/** Authenticated resolve for /p/[id] — redirects to reader or unavailable. */
export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await resolvePastoralShareLink(ctx, id), ctx.requestId);
});
