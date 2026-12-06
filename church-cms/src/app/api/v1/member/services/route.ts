import { withApiHandler, jsonOk } from '@/platform/http';
import { getMemberServicesHub } from '@/modules/member-services';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getMemberServicesHub(ctx), ctx.requestId);
});
