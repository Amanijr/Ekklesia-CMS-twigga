import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { changePin, changePinBodySchema } from '@/platform/auth';

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, changePinBodySchema);
  const result = await changePin(ctx, body);
  return jsonOk(result, ctx.requestId);
});
