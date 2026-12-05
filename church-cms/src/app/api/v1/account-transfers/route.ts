import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  createAccountTransfer,
  createAccountTransferBodySchema,
  listAccountTransfers,
  listAccountTransfersQuerySchema,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listAccountTransfersQuerySchema);
  const result = await listAccountTransfers(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createAccountTransferBodySchema);
  const transfer = await createAccountTransfer(ctx, body);
  return jsonCreated(transfer, ctx.requestId, `/api/v1/account-transfers/${transfer.id}`);
});
