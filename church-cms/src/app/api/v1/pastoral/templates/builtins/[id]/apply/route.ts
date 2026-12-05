import { withApiHandler, jsonOk } from '@/platform/http';
import { applyBuiltInPastoralTemplate } from '@/modules/pastoral';
import { assertCanReadPastoralContent } from '@/modules/pastoral/policies';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  assertCanReadPastoralContent(ctx);
  const id = (await routeCtx!.params).id;
  return jsonOk(applyBuiltInPastoralTemplate(id), ctx.requestId);
});
