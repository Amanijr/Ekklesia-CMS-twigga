import { withApiHandler, jsonOk } from '@/platform/http';
import { listMemberLibrary } from '@/modules/pastoral';

/** Private member library — bookmarks, continue, completed. */
export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listMemberLibrary(ctx), ctx.requestId);
});
