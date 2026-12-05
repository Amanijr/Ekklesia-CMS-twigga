import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import { reportComment, reportCommentBodySchema } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const params = await routeCtx!.params;
  const body = await parseJsonBody(request, reportCommentBodySchema);
  return jsonOk(
    await reportComment(ctx, params.id, params.commentId, body),
    ctx.requestId,
  );
});
