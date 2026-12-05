import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { duplicatePastoralContent } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const content = await duplicatePastoralContent(ctx, id);
  return Response.json(content, {
    status: 201,
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
