import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  declineMemberPost,
  declineMemberPostBodySchema,
} from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, declineMemberPostBodySchema);
  return jsonOk(await declineMemberPost(ctx, id, body), ctx.requestId);
});
