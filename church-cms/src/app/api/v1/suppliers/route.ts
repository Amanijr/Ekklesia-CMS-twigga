import { withApiHandler, parseJsonBody, parseQuery, jsonCreated, jsonOk } from '@/platform/http';
import { z } from 'zod';
import { createSupplierBodySchema } from '@/modules/finance';
import { createSupplier, listSuppliers } from '@/modules/finance/suppliers';

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
}).strict();

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listQuery);
  const result = await listSuppliers(ctx, query.limit);
  return jsonOk(result, ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createSupplierBodySchema);
  const supplier = await createSupplier(ctx, body);
  return jsonCreated(supplier, ctx.requestId, `/api/v1/suppliers/${supplier.id}`);
});
