import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  decideProjectContributionBodySchema,
  decideProjectContribution,
} from '@/modules/finance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decideProjectContributionBodySchema);
  const contribution = await decideProjectContribution(ctx, id, body);
  return jsonOk(contribution, ctx.requestId);
});
