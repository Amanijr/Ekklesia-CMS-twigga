import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { getMyGivingStatement } from '@/modules/giving';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const row = await getMyGivingStatement(ctx, id);
  return Response.json(row, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
