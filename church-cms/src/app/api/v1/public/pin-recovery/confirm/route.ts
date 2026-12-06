import {
  withPublicApiHandler,
  parseJsonBody,
  jsonOk,
} from '@/platform/http';
import {
  pinRecoveryConfirmBodySchema,
  confirmPinRecovery,
} from '@/platform/auth';

export const POST = withPublicApiHandler(async (request, _routeCtx, requestId) => {
  const body = await parseJsonBody(request, pinRecoveryConfirmBodySchema);
  const result = await confirmPinRecovery(request, body);
  return jsonOk(result, requestId ?? '');
});
