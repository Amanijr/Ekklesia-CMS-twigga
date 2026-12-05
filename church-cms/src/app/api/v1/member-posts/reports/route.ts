import { withApiHandler, jsonOk, parseQuery } from '@/platform/http';
import {
  listMemberPostReports,
  listMemberPostReportsQuerySchema,
} from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(
    new URL(request.url),
    listMemberPostReportsQuerySchema,
  );
  return jsonOk(await listMemberPostReports(ctx, query), ctx.requestId);
});
