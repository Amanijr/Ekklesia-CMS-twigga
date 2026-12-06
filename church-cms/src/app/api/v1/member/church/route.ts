import { withApiHandler, jsonOk } from '@/platform/http';
import { getMemberChurchProfile } from '@/modules/member-home';

/** Member My Church — About / Services / Ministries / Contact. */
export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getMemberChurchProfile(ctx), ctx.requestId);
});
