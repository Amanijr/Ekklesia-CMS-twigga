import { withApiHandler, parseJsonBody, parseQuery, jsonOk } from '@/platform/http';
import {
  createFinancialQueryBodySchema,
  createMyFinancialQuery,
  listMyFinancialQueries,
  listMyFinancialQueriesQuerySchema,
} from '@/modules/giving';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(
    new URL(request.url),
    listMyFinancialQueriesQuerySchema,
  );
  return jsonOk(await listMyFinancialQueries(ctx, query), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createFinancialQueryBodySchema);
  return jsonOk(await createMyFinancialQuery(ctx, body), ctx.requestId);
});
