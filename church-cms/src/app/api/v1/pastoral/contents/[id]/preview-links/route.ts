import { withApiHandler, jsonCreated, jsonOk } from '@/platform/http';
import {
  createPastoralPreviewLink,
  listPastoralPreviewLinks,
} from '@/modules/pastoral/preview-tokens';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await listPastoralPreviewLinks(ctx, id), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const link = await createPastoralPreviewLink(ctx, id);
  return jsonCreated(link, ctx.requestId, link.url);
});
