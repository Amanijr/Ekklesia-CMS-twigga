import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import { getProject, updateProject, updateProjectBodySchema } from '@/modules/finance';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const project = await getProject(ctx, id);
  return jsonOk(project, ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateProjectBodySchema);
  const project = await updateProject(ctx, id, body);
  return jsonOk(project, ctx.requestId);
});
