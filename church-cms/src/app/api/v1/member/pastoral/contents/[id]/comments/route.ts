import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  createComment,
  createCommentBodySchema,
  getContentEngagement,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getContentEngagement(ctx, id), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, createCommentBodySchema);
  return jsonOk(await createComment(ctx, id, body), ctx.requestId);
});
