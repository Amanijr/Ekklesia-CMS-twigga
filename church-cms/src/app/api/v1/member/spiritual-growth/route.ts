import { z } from 'zod';
import { withApiHandler, jsonOk } from '@/platform/http';
import {
  getSpiritualGrowthHub,
  SPIRITUAL_GROWTH_CATEGORIES,
} from '@/modules/member-home/spiritual-growth';

const querySchema = z
  .object({
    category: z.enum(SPIRITUAL_GROWTH_CATEGORIES).optional(),
    q: z.string().trim().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict();

/** Spiritual Growth hub — categories, search, published pastoral resources. */
export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const parsed = querySchema.parse({
    category: url.searchParams.get('category') ?? undefined,
    q: url.searchParams.get('q') ?? undefined,
    limit: url.searchParams.get('limit') ?? undefined,
  });
  return jsonOk(await getSpiritualGrowthHub(ctx, parsed), ctx.requestId);
});
