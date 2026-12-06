import { withApiHandler, parseJsonBody, parseQuery, jsonCreated, jsonOk } from '@/platform/http';
import { z } from 'zod';
import { createSupplierInvoiceBodySchema } from '@/modules/finance';
import { createSupplierInvoice, listSupplierInvoices } from '@/modules/finance/suppliers';

const listQuery = z
  .object({
    supplierId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listQuery);
  const result = await listSupplierInvoices(ctx, query.supplierId, query.limit);
  return jsonOk(result, ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createSupplierInvoiceBodySchema);
  const invoice = await createSupplierInvoice(ctx, body);
  return jsonCreated(
    invoice,
    ctx.requestId,
    `/api/v1/supplier-invoices/${invoice.id}`,
  );
});
