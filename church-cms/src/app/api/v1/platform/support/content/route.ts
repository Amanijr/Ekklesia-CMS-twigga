import { jsonOk, parseQuery, withPlatformApiHandler } from '@/platform/http';
import { inspectSupportContent, inspectSupportContentQuerySchema } from '@/modules/platform-ops';

export const GET = withPlatformApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), inspectSupportContentQuerySchema);
  return jsonOk(await inspectSupportContent(ctx, query), ctx.requestId, {
    headers: { 'Cache-Control': 'no-store' },
  });
});
