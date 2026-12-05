import { z } from 'zod';
import { withApiHandler, jsonOk } from '@/platform/http';
import { listMemberFeed } from '@/modules/member-home';

const querySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional(),
    cursor: z.string().trim().max(500).optional(),
  })
  .strict();

/** Paginated member Home feed (pastoral + announcements). */
export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const parsed = querySchema.parse({
    limit: url.searchParams.get('limit') ?? undefined,
    cursor: url.searchParams.get('cursor') ?? undefined,
  });
  return jsonOk(await listMemberFeed(ctx, parsed), ctx.requestId);
});
