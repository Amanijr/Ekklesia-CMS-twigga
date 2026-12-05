import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  upsertReflection,
  upsertReflectionBodySchema,
} from '@/modules/pastoral';

export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, upsertReflectionBodySchema);
  return jsonOk(await upsertReflection(ctx, id, body), ctx.requestId);
});
