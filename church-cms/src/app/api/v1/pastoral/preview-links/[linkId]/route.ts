import { withApiHandler, jsonOk } from '@/platform/http';
import { revokePastoralPreviewLink } from '@/modules/pastoral/preview-tokens';

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const linkId = (await routeCtx!.params).linkId;
  return jsonOk(await revokePastoralPreviewLink(ctx, linkId), ctx.requestId);
});
