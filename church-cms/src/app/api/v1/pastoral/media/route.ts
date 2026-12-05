import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import {
  listPastoralMediaLibrary,
  listPastoralMediaQuerySchema,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listPastoralMediaQuerySchema);
  const result = await listPastoralMediaLibrary(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
