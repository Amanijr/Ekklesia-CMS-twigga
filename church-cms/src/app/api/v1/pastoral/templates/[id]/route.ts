import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  deletePastoralTemplate,
  updatePastoralTemplate,
  updatePastoralTemplateBodySchema,
} from '@/modules/pastoral';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updatePastoralTemplateBodySchema);
  return jsonOk(await updatePastoralTemplate(ctx, id, body), ctx.requestId);
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await deletePastoralTemplate(ctx, id), ctx.requestId);
});
