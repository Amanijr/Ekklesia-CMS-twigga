/* eslint-disable @typescript-eslint/no-explicit-any */
import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import { updateAccountBodySchema, updateAccount, listAccounts } from '@/modules/finance';
import { notFound } from '@/platform/errors';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const { data } = await listAccounts(ctx);
  const row = data.find((a: any) => a.id === id);
  if (!row) throw notFound();
  return jsonOk(row, ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updateAccountBodySchema);
  return jsonOk(await updateAccount(ctx, id, body), ctx.requestId);
});
