import { withApiHandler, jsonOk } from '@/platform/http';
import { listUnreadMemberPostNotices } from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listUnreadMemberPostNotices(ctx), ctx.requestId);
});
