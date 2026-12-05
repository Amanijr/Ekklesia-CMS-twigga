import { withApiHandler, jsonOk } from '@/platform/http';
import { listMySessions, revokeOtherSessions } from '@/platform/auth';

export const GET = withApiHandler(async (ctx, request) => {
  return jsonOk(await listMySessions(ctx, request), ctx.requestId);
});

/** Revoke all sessions except the current one. */
export const DELETE = withApiHandler(async (ctx, request) => {
  return jsonOk(await revokeOtherSessions(ctx, request), ctx.requestId);
});
