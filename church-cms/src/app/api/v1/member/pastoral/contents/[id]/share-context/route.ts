import { withApiHandler, jsonOk } from '@/platform/http';
import { getShareSheetContext } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getShareSheetContext(ctx, id), ctx.requestId);
});
