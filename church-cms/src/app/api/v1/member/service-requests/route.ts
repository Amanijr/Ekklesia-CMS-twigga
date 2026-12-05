import {
  withApiHandler,
  parseJsonBody,
  jsonCreated,
  jsonOk,
} from '@/platform/http';
import {
  createServiceRequestBodySchema,
  createServiceRequest,
  listMyServiceRequests,
} from '@/modules/member-services';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listMyServiceRequests(ctx), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createServiceRequestBodySchema);
  const row = await createServiceRequest(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/member/service-requests/${row.id}`);
});
