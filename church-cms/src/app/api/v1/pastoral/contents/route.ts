import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  createPastoralContent,
  createPastoralContentBodySchema,
  listPastoralContents,
  listPastoralContentsQuerySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listPastoralContentsQuerySchema);
  const result = await listPastoralContents(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createPastoralContentBodySchema);
  const content = await createPastoralContent(ctx, body);
  return jsonCreated(
    content,
    ctx.requestId,
    `/api/v1/pastoral/contents/${content.id}`,
  );
});
