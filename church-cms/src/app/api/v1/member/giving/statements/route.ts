import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  REQUEST_ID_HEADER,
  jsonCreated,
} from '@/platform/http';
import {
  createGivingStatementBodySchema,
  createMyGivingStatement,
  listGivingStatementsQuerySchema,
  listMyGivingStatements,
} from '@/modules/giving';

/** List previously generated personal statements (self-only). */
export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listGivingStatementsQuerySchema);
  const result = await listMyGivingStatements(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});

/** Generate + persist a statement snapshot for the period. */
export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createGivingStatementBodySchema);
  const row = await createMyGivingStatement(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/member/giving/statements/${row.id}`);
});
