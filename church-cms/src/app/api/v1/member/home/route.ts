import { withApiHandler, jsonOk } from '@/platform/http';
import { getMemberHomeDashboard } from '@/modules/member-home';

/** Aggregated Member Home dashboard — authenticated, church-scoped. */
export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getMemberHomeDashboard(ctx), ctx.requestId);
});
