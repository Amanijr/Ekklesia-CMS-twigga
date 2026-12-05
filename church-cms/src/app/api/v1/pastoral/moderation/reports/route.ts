import {
  withApiHandler,
  jsonOk,
  parseQuery,
} from '@/platform/http';
import { listModerationQueue, listReportsQuerySchema } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listReportsQuerySchema);
  return jsonOk(await listModerationQueue(ctx, query), ctx.requestId);
});
