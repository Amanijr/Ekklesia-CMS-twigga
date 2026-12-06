import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import { getOfferingSummary, offeringSummaryQuerySchema } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), offeringSummaryQuerySchema);
  const result = await getOfferingSummary(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});
