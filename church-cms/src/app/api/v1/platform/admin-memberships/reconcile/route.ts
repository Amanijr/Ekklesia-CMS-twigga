import {
  withPlatformApiHandler,
  parseJsonBody,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import { reconcileAdminMemberships } from '@/modules/access-control/reconcile-admin-memberships';
import { reconcileAdminMembershipsBodySchema } from '@/modules/platform-ops/schemas';

export const POST = withPlatformApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, reconcileAdminMembershipsBodySchema);
  const summary = await reconcileAdminMemberships(ctx, body);
  return Response.json(summary, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});