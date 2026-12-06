import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import { resolveReport, resolveReportBodySchema } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, resolveReportBodySchema);
  return jsonOk(await resolveReport(ctx, id, body), ctx.requestId);
});
