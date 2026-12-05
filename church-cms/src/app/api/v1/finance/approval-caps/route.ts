import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  getApprovalCaps,
  updateApprovalCaps,
  updateApprovalCapsBodySchema,
} from '@/modules/finance';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getApprovalCaps(ctx), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, updateApprovalCapsBodySchema);
  return jsonOk(await updateApprovalCaps(ctx, body), ctx.requestId);
});
