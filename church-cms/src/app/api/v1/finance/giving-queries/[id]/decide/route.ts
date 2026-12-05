import {
  withApiHandler,
  parseJsonBody,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  decideFinancialQuery,
  decideFinancialQueryBodySchema,
} from '@/modules/giving';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decideFinancialQueryBodySchema);
  const row = await decideFinancialQuery(ctx, id, body);
  return Response.json(row, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
