import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  updateFinancialAccountBodySchema,
  getFinancialAccount,
  updateFinancialAccount,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getFinancialAccount(ctx, id), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateFinancialAccountBodySchema);
  return jsonOk(await updateFinancialAccount(ctx, id, body), ctx.requestId);
});
