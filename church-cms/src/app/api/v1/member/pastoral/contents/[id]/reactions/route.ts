import { withApiHandler, jsonOk, parseJsonBody } from '@/platform/http';
import {
  clearReaction,
  setReaction,
  setReactionBodySchema,
} from '@/modules/pastoral';

function parseView(
  request: Request,
): 'summary' | 'full' {
  const url = new URL(request.url);
  return url.searchParams.get('view') === 'summary' ? 'summary' : 'full';
}

export const PUT = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, setReactionBodySchema);
  return jsonOk(
    await setReaction(ctx, id, body, { view: parseView(request) }),
    ctx.requestId,
  );
});

export const DELETE = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(
    await clearReaction(ctx, id, { view: parseView(request) }),
    ctx.requestId,
  );
});
