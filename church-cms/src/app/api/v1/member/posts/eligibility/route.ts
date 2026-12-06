import { withApiHandler, jsonOk } from '@/platform/http';
import { getMemberPostEligibility } from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getMemberPostEligibility(ctx), ctx.requestId);
});
