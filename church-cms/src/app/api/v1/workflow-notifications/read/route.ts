import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  markWorkflowNotificationsRead,
  markWorkflowNotificationsReadSchema,
} from '@/modules/governance';

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, markWorkflowNotificationsReadSchema);
  return jsonOk(await markWorkflowNotificationsRead(ctx, body), ctx.requestId);
});
