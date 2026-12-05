import { withApiHandler, jsonOk } from '@/platform/http';
import { markMemberPostNoticeRead } from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await markMemberPostNoticeRead(ctx, id), ctx.requestId);
});
