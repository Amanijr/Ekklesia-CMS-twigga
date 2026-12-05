import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  deleteOwnComment,
  updateCommentBodySchema,
  updateOwnComment,
} from '@/modules/pastoral';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const params = await routeCtx!.params;
  const body = await parseJsonBody(request, updateCommentBodySchema);
  return jsonOk(
    await updateOwnComment(ctx, params.id, params.commentId, body),
    ctx.requestId,
  );
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const params = await routeCtx!.params;
  return jsonOk(
    await deleteOwnComment(ctx, params.id, params.commentId),
    ctx.requestId,
  );
});
