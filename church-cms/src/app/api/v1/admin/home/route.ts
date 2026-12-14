import { withApiHandler, jsonOk } from '@/platform/http';
import { getAdminHomeDashboard } from '@/modules/admin-home';

/** Aggregated staff dashboard — authenticated, church-scoped. */
export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getAdminHomeDashboard(ctx), ctx.requestId);
});
