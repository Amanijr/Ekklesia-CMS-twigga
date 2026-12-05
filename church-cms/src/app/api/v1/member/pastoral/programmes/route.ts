import { withApiHandler, jsonOk } from '@/platform/http';
import { listPublishedProgrammesForMember } from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listPublishedProgrammesForMember(ctx), ctx.requestId);
});
