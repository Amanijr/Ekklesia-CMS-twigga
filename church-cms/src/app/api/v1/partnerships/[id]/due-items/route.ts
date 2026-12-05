import { withApiHandler, parseQuery, jsonOk } from '@/platform/http';
import {
  generatePartnershipDueItems,
  listDueItemsQuerySchema,
  listPartnershipDueItems,
} from '@/modules/partnerships';

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const query = parseQuery(new URL(request.url), listDueItemsQuerySchema);
  return jsonOk(await listPartnershipDueItems(ctx, id, query), ctx.requestId);
});

/** Extend/refresh schedule (idempotent). Active partnerships only. */
export const POST = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await generatePartnershipDueItems(ctx, id), ctx.requestId);
});
