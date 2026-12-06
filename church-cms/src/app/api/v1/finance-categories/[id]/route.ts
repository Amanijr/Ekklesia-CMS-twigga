import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  updateFinanceCategoryBodySchema,
  getFinanceCategory,
  updateFinanceCategory,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await getFinanceCategory(ctx, id), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateFinanceCategoryBodySchema);
  return jsonOk(await updateFinanceCategory(ctx, id, body), ctx.requestId);
});
