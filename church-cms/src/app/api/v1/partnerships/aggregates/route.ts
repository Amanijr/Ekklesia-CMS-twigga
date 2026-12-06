import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import {
  getMinistryPartnershipAggregate,
  ministryAggregateQuerySchema,
} from '@/modules/partnerships';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), ministryAggregateQuerySchema);
  const result = await getMinistryPartnershipAggregate(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});
