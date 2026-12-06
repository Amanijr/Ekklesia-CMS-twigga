import {
  withApiHandler,
  parseJsonBody,
  jsonOk,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  deletePastoralContent,
  getPastoralContent,
  updatePastoralContent,
  updatePastoralContentBodySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const content = await getPastoralContent(ctx, id);
  return jsonOk(content, ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updatePastoralContentBodySchema);
  const content = await updatePastoralContent(ctx, id, body);
  return Response.json(content, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await deletePastoralContent(ctx, id), ctx.requestId);
});
