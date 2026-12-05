import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  updatePartnershipStatus,
  updatePartnershipStatusBodySchema,
} from '@/modules/partnerships';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updatePartnershipStatusBodySchema);
  return jsonOk(await updatePartnershipStatus(ctx, id, body), ctx.requestId);
});
