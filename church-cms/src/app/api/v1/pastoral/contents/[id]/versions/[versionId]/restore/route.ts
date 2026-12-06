import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { restorePastoralContentVersion } from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const params = await routeCtx!.params;
  const content = await restorePastoralContentVersion(
    ctx,
    params.id,
    params.versionId,
  );
  return Response.json(content, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
