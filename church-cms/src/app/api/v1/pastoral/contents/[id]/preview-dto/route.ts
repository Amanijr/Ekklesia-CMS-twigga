import { withApiHandler, jsonOk } from '@/platform/http';
import { getPastoralPreviewDto } from '@/modules/pastoral/preview-dto';

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const url = new URL(request.url);
  const localeRaw = url.searchParams.get('locale');
  const locale = localeRaw === 'sw' ? 'sw' : 'en';
  return jsonOk(await getPastoralPreviewDto(ctx, id, locale), ctx.requestId);
});
