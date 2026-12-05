import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  decideContribution,
  decideContributionBodySchema,
} from '@/modules/partnerships';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decideContributionBodySchema);
  const row = await decideContribution(ctx, id, body);
  return jsonOk(row, ctx.requestId);
});
