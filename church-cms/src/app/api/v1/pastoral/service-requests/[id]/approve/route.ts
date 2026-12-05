import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  decideNoteBodySchema,
  approveServiceRequest,
} from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decideNoteBodySchema);
  return jsonOk(await approveServiceRequest(ctx, id, body.note), ctx.requestId);
});
