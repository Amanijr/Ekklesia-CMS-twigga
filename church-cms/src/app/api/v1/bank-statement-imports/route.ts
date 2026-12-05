import { withApiHandler, parseJsonBody, jsonCreated } from '@/platform/http';
import { importBankStatementBodySchema } from '@/modules/finance';
import { importBankStatementCsv } from '@/modules/finance/bank-import';

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, importBankStatementBodySchema);
  const result = await importBankStatementCsv(ctx, body);
  return jsonCreated(result, ctx.requestId, `/api/v1/bank-statement-imports/${result.id}`);
});
