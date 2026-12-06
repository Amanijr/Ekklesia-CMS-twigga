import { withApiHandler, jsonOk } from '@/platform/http';
import { getBankStatementImport } from '@/modules/finance/bank-import';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await getBankStatementImport(ctx, id);
  return jsonOk(result, ctx.requestId);
});
