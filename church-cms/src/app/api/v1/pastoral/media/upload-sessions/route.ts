import {
  withApiHandler,
  parseJsonBody,
  jsonCreated,
} from '@/platform/http';
import {
  createPastoralUploadSessionBodySchema,
  createPastoralUploadSession,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(
    request,
    createPastoralUploadSessionBodySchema,
  );
  const session = await createPastoralUploadSession(ctx, body);
  return jsonCreated(
    session,
    ctx.requestId,
    `/api/v1/pastoral/media/upload-sessions/${session.sessionId}`,
  );
});
