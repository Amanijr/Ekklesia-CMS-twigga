import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { getFund, updateFund, updateFundBodySchema } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getFund(ctx, id), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateFundBodySchema);
  return jsonOk(await updateFund(ctx, id, body), ctx.requestId);
});
