import { withApiHandler, jsonOk } from '@/platform/http';
import { deleteOwnMemberPostComment } from '@/modules/member-posts';

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const params = await routeCtx!.params;
  return jsonOk(
    await deleteOwnMemberPostComment(ctx, params.id, params.commentId),
    ctx.requestId,
  );
});
