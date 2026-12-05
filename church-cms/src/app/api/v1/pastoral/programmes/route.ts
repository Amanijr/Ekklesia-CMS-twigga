import {
  withApiHandler,
  parseJsonBody,
  jsonOk,
  jsonCreated,
} from '@/platform/http';
import {
  createProgramme,
  createProgrammeBodySchema,
  listProgrammes,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listProgrammes(ctx), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createProgrammeBodySchema);
  const row = await createProgramme(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/pastoral/programmes/${row.id}`);
});
