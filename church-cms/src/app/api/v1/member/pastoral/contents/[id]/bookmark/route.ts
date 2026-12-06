import { withApiHandler, jsonOk } from '@/platform/http';
import { addBookmark, removeBookmark } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await addBookmark(ctx, id), ctx.requestId);
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await removeBookmark(ctx, id), ctx.requestId);
});
