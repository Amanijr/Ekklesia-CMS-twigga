import { withApiHandler, parseOptionalJsonBody, jsonOk } from '@/platform/http';
import { submitApprovalBodySchema, submitBudget } from '@/modules/governance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseOptionalJsonBody(request, submitApprovalBodySchema);
  const result = await submitBudget(ctx, id, body);
  return jsonOk(result, ctx.requestId);
});
