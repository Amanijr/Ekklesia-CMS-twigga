import { withApiHandler, jsonOk } from '@/platform/http';
import { removeMemberPost } from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await removeMemberPost(ctx, id), ctx.requestId);
});
