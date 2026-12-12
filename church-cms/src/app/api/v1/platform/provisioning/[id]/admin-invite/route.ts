import { jsonOk, parseJsonBody, withPlatformApiHandler } from '@/platform/http';
import { notFound } from '@/platform/errors';
import { reissueAdminInvite, reissueAdminInviteBodySchema } from '@/modules/platform-ops';

export const POST = withPlatformApiHandler(async (ctx, request, routeCtx) => {
  const params = await routeCtx?.params;
  if (!params?.id) throw notFound();
  const body = await parseJsonBody(request, reissueAdminInviteBodySchema);
  return jsonOk(await reissueAdminInvite(ctx, params.id, body), ctx.requestId);
});
