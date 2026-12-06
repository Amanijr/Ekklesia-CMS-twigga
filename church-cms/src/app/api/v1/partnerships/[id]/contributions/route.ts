import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  listContributionsQuerySchema,
  listPartnershipContributions,
  recordContribution,
  recordContributionBodySchema,
} from '@/modules/partnerships';

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const query = parseQuery(new URL(request.url), listContributionsQuerySchema);
  const result = await listPartnershipContributions(ctx, id, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, recordContributionBodySchema);
  const row = await recordContribution(ctx, id, body);
  return jsonCreated(
    row,
    ctx.requestId,
    `/api/v1/partnerships/contributions/${row.id}`,
  );
});
