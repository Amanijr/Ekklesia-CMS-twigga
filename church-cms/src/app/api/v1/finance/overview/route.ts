import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { financeOverviewQuerySchema, getFinanceOverview } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const query = financeOverviewQuerySchema.parse(
    Object.fromEntries(url.searchParams.entries()),
  );
  const result = await getFinanceOverview(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});
