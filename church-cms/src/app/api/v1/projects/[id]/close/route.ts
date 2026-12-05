import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { closeProjectBodySchema, closeProject } from '@/modules/finance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, closeProjectBodySchema);
  const project = await closeProject(ctx, id, body);
  return jsonOk(project, ctx.requestId);
});
