import { withApiHandler, jsonOk } from '@/platform/http';
import { payExpense, payExpenseBodySchema } from '@/modules/governance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  let raw: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) raw = JSON.parse(text) as unknown;
  } catch {
    raw = {};
  }
  const parsed = payExpenseBodySchema.safeParse(raw);
  const body = parsed.success ? parsed.data : {};
  const expense = await payExpense(ctx, id, body);
  return jsonOk(expense, ctx.requestId);
});
