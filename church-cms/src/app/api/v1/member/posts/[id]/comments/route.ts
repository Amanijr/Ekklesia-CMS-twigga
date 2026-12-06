import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  createMemberPostComment,
  createMemberPostCommentBodySchema,
  getMemberPostEngagement,
} from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getMemberPostEngagement(ctx, id), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, createMemberPostCommentBodySchema);
  return jsonOk(await createMemberPostComment(ctx, id, body), ctx.requestId);
});
