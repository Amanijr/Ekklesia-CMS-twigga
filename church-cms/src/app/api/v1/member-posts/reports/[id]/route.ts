import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  resolveMemberPostReport,
  resolveMemberPostReportBodySchema,
} from '@/modules/member-posts';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, resolveMemberPostReportBodySchema);
  return jsonOk(await resolveMemberPostReport(ctx, id, body), ctx.requestId);
});
