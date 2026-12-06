import { withApiHandler, jsonOk } from '@/platform/http';
import { listWorkflowNotifications } from '@/modules/governance';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get('limit') ?? '25');
  const limit = Number.isFinite(rawLimit) ? rawLimit : 25;
  const payload = await listWorkflowNotifications(ctx, limit);
  return jsonOk(payload, ctx.requestId);
});
