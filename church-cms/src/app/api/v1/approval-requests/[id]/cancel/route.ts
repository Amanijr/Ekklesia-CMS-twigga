import { withApiHandler, parseOptionalJsonBody, jsonOk } from '@/platform/http';
import {
  cancelApprovalBodySchema,
  withdrawApprovalRequest,
} from '@/modules/governance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseOptionalJsonBody(request, cancelApprovalBodySchema);
  return jsonOk(await withdrawApprovalRequest(ctx, id, body), ctx.requestId);
});
