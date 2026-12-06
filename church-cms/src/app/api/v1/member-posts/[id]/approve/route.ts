import { withApiHandler, jsonOk } from '@/platform/http';
import { approveMemberPost } from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await approveMemberPost(ctx, id), ctx.requestId);
});
