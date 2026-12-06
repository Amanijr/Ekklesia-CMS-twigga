import { withApiHandler, jsonOk } from '@/platform/http';
import { listPendingMemberPosts } from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const limitRaw = url.searchParams.get('limit');
  const limit = limitRaw ? Number(limitRaw) : 50;
  return jsonOk(
    await listPendingMemberPosts(
      ctx,
      Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 50,
    ),
    ctx.requestId,
  );
});
