import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import { listMyGifts, listMyGiftsQuerySchema } from '@/modules/finance';

/** Member self-view of attributed, verified/posted income. */
export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listMyGiftsQuerySchema);
  const result = await listMyGifts(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});
