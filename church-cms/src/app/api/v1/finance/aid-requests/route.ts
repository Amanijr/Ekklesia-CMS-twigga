import { withApiHandler, jsonOk } from '@/platform/http';
import { listFinanceAidQueue } from '@/modules/member-services';

export const GET = withApiHandler(async (ctx, request) => {
  const limit = Number(new URL(request.url).searchParams.get('limit') ?? '50');
  return jsonOk(await listFinanceAidQueue(ctx, limit), ctx.requestId);
});
