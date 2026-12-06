import { withApiHandler, jsonOk } from '@/platform/http';
import { listMyAffiliations } from '@/modules/people';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listMyAffiliations(ctx), ctx.requestId);
});
