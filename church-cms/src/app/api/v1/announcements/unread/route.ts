import { withApiHandler, jsonOk } from '@/platform/http';
import { listMyUnreadAnnouncements } from '@/modules/messaging';

/** Unread published announcements for the authenticated member. */
export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await listMyUnreadAnnouncements(ctx), ctx.requestId);
});
