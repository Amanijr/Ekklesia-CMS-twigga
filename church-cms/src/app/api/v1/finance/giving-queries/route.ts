import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import {
  listFinanceFinancialQueries,
  listFinanceFinancialQueriesQuerySchema,
} from '@/modules/giving';

/** Finance resolution queue for member giving queries. */
export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(
    new URL(request.url),
    listFinanceFinancialQueriesQuerySchema,
  );
  const result = await listFinanceFinancialQueries(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
