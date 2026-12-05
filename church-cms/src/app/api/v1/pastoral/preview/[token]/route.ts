import { withApiHandler, jsonOk } from '@/platform/http';
import { resolvePastoralPreviewToken } from '@/modules/pastoral/preview-tokens';

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const token = (await routeCtx!.params).token;
  const url = new URL(request.url);
  const localeRaw = url.searchParams.get('locale');
  const locale = localeRaw === 'sw' ? 'sw' : 'en';
  return jsonOk(
    await resolvePastoralPreviewToken(ctx, token, locale),
    ctx.requestId,
  );
});
