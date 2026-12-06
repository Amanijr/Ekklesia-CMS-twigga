import {
  withApiHandler,
  parseJsonBody,
  parseQuery,
  jsonCreated,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  createPartnership,
  createPartnershipBodySchema,
  listConfidentialPartnerships,
  listMyPartnerships,
  listPartnershipsQuerySchema,
} from '@/modules/partnerships';
import { can } from '@/modules/access-control/can';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), listPartnershipsQuerySchema);
  const mine = new URL(request.url).searchParams.get('mine') === '1';
  const result =
    mine || !can(ctx, 'partnerships:confidential_read')
      ? await listMyPartnerships(ctx, query)
      : await listConfidentialPartnerships(ctx, query);
  return Response.json(result, { headers: { [REQUEST_ID_HEADER]: ctx.requestId } });
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createPartnershipBodySchema);
  const row = await createPartnership(ctx, body);
  return jsonCreated(row, ctx.requestId, `/api/v1/partnerships/${row.id}`);
});
