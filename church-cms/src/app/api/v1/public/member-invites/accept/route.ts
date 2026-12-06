import {
  withPublicApiHandler,
  parseJsonBody,
  jsonOk,
} from '@/platform/http';
import {
  acceptMemberInvite,
  acceptMemberInviteBodySchema,
} from '@/modules/people';

export const POST = withPublicApiHandler(async (request, _routeCtx, requestId) => {
  const body = await parseJsonBody(request, acceptMemberInviteBodySchema);
  const result = await acceptMemberInvite(body);
  return jsonOk(result, requestId ?? '');
});
