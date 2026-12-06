import { withApiHandler, jsonOk } from '@/platform/http';
import {
  countUnreadPastoralNotices,
  listUnreadPastoralNotices,
} from '@/modules/pastoral';

export const GET = withApiHandler(async (ctx) => {
  const [items, unreadCount] = await Promise.all([
    listUnreadPastoralNotices(ctx),
    countUnreadPastoralNotices(ctx),
  ]);
  return jsonOk({ items, unreadCount }, ctx.requestId);
});
