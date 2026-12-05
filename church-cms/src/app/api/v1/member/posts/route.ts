import {
  withApiHandler,
  jsonOk,
  parseJsonBody,
  parseQuery,
} from '@/platform/http';
import {
  createMemberPost,
  createMemberPostBodySchema,
  listMemberPostsQuerySchema,
  listMyMemberPosts,
} from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listMemberPostsQuerySchema);
  return jsonOk(await listMyMemberPosts(ctx, query), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createMemberPostBodySchema);
  return jsonOk(await createMemberPost(ctx, body), ctx.requestId);
});
