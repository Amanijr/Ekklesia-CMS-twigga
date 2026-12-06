import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  createAccountReconciliation,
  createAccountReconciliationBodySchema,
  listAccountReconciliations,
  listAccountReconciliationsQuerySchema,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listAccountReconciliationsQuerySchema);
  const result = await listAccountReconciliations(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createAccountReconciliationBodySchema);
  const recon = await createAccountReconciliation(ctx, body);
  return jsonCreated(recon, ctx.requestId, `/api/v1/account-reconciliations/${recon.id}`);
});
