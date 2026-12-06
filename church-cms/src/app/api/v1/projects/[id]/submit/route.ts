import { withApiHandler, jsonOk } from '@/platform/http';
import { submitProject } from '@/modules/finance';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const project = await submitProject(ctx, id);
  return jsonOk(project, ctx.requestId);
});
