import { withApiHandler, jsonOk } from '@/platform/http';
import { seedFinanceMakeup } from '@/modules/finance';

export const POST = withApiHandler(async (ctx) => {
  const result = await seedFinanceMakeup(ctx);
  return jsonOk(result, ctx.requestId);
});
