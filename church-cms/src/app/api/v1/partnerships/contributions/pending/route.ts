import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { listPendingContributions } from '@/modules/partnerships';

export const GET = withApiHandler(async (ctx) => {
  const result = await listPendingContributions(ctx, 50);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});
