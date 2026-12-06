import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  completePastoralUploadSession,
  completePastoralUploadSessionBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  let durationSeconds: number | undefined;
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const body = await parseJsonBody(
      request,
      completePastoralUploadSessionBodySchema,
    );
    durationSeconds = body.durationSeconds;
  }
  const uploaded = await completePastoralUploadSession(ctx, id, {
    durationSeconds,
  });
  return jsonOk(uploaded, ctx.requestId);
});
