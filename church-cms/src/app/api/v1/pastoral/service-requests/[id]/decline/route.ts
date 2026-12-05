import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  decideNoteBodySchema,
  declineServiceRequest,
} from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, decideNoteBodySchema);
  return jsonOk(await declineServiceRequest(ctx, id, body.note), ctx.requestId);
});
