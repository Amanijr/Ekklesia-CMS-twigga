import {
  withApiHandler,
  parseQuery,
  jsonOk,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  listServiceRequestsQuerySchema,
  listStaffServiceRequests,
  getCareQueueCounts,
} from '@/modules/member-services';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  if (url.searchParams.get('counts') === '1') {
    return jsonOk(await getCareQueueCounts(ctx), ctx.requestId);
  }
  const query = parseQuery(url, listServiceRequestsQuerySchema);
  const mineOnly = url.searchParams.get('mine') === '1';
  const result = await listStaffServiceRequests(ctx, { ...query, mineOnly });
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
