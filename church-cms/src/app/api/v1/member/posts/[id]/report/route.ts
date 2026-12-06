import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  reportMemberPost,
  reportMemberPostBodySchema,
} from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, reportMemberPostBodySchema);
  return jsonOk(await reportMemberPost(ctx, id, body), ctx.requestId);
});
