import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  clearMemberPostReaction,
  setMemberPostReaction,
  setMemberPostReactionBodySchema,
} from '@/modules/member-posts';

export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, setMemberPostReactionBodySchema);
  return jsonOk(await setMemberPostReaction(ctx, id, body), ctx.requestId);
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await clearMemberPostReaction(ctx, id), ctx.requestId);
});
