import { z } from 'zod';
import {
  withPublicApiHandler,
  parseJsonBody,
  jsonOk,
} from '@/platform/http';
import { peekMemberInvite } from '@/modules/people';

const bodySchema = z.object({ token: z.string().min(20).max(200) }).strict();

export const POST = withPublicApiHandler(async (request, _routeCtx, requestId) => {
  const body = await parseJsonBody(request, bodySchema);
  const result = await peekMemberInvite(body.token);
  return jsonOk(result, requestId ?? '');
});
