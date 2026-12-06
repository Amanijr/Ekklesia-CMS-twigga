import {
  withApiHandler,
  jsonOk,
  parseJsonBody,
} from '@/platform/http';
import {
  deleteMemberPost,
  getMemberPost,
  updateMemberPost,
  updateMemberPostBodySchema,
} from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getMemberPost(ctx, id, { asOwner: true }), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateMemberPostBodySchema);
  return jsonOk(await updateMemberPost(ctx, id, body), ctx.requestId);
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await deleteMemberPost(ctx, id), ctx.requestId);
});
