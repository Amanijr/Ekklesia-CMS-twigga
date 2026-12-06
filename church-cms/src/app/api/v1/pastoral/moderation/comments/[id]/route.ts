import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import { moderateComment, moderateCommentBodySchema } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, moderateCommentBodySchema);
  return jsonOk(await moderateComment(ctx, id, body), ctx.requestId);
});
