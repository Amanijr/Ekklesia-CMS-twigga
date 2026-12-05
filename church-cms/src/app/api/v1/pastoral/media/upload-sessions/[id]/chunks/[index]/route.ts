import { withApiHandler, jsonOk } from '@/platform/http';
import { validationFailed } from '@/platform/errors';
import { putPastoralUploadChunk } from '@/modules/pastoral';

export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const params = await routeCtx!.params;
  const id = params.id;
  const indexRaw = params.index;
  const index = Number(indexRaw);
  if (!Number.isInteger(index) || index < 0) {
    throw validationFailed([
      { field: 'index', code: 'invalid', message: 'Chunk index must be an integer' },
    ]);
  }

  const bytes = Buffer.from(await request.arrayBuffer());
  const result = await putPastoralUploadChunk(ctx, id, index, bytes);
  return jsonOk(result, ctx.requestId);
});
