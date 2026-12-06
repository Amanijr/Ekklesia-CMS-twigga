import { withApiHandler, jsonOk } from '@/platform/http';
import { getApprovalRequestDetail } from '@/modules/governance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getApprovalRequestDetail(ctx, id), ctx.requestId);
});
