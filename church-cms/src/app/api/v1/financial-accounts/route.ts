import { withApiHandler, parseJsonBody, jsonCreated, REQUEST_ID_HEADER } from '@/platform/http';
import {
  createFinancialAccountBodySchema,
  listFinancialAccountsQuerySchema,
  createFinancialAccount,
  listFinancialAccounts,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const query = listFinancialAccountsQuerySchema.parse(
    Object.fromEntries(url.searchParams.entries()),
  );
  const result = await listFinancialAccounts(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createFinancialAccountBodySchema);
  const row = await createFinancialAccount(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/financial-accounts/${row.id}`);
});
