import {
  withPublicApiHandler,
  parseJsonBody,
  jsonOk,
} from '@/platform/http';
import {
  pinRecoveryRequestBodySchema,
  requestPinRecovery,
} from '@/platform/auth';

export const POST = withPublicApiHandler(async (request, _routeCtx, requestId) => {
  const body = await parseJsonBody(request, pinRecoveryRequestBodySchema);
  const result = await requestPinRecovery(request, body);
  return jsonOk(result, requestId ?? '');
});
