import { withApiHandler, parseJsonBody, jsonCreated, REQUEST_ID_HEADER } from '@/platform/http';
import {
  createFinanceCategoryBodySchema,
  listFinanceCategoriesQuerySchema,
  createFinanceCategory,
  listFinanceCategories,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const query = listFinanceCategoriesQuerySchema.parse(
    Object.fromEntries(url.searchParams.entries()),
  );
  const result = await listFinanceCategories(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createFinanceCategoryBodySchema);
  const row = await createFinanceCategory(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/finance-categories/${row.id}`);
});
