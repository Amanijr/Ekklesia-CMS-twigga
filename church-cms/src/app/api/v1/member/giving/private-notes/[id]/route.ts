import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  deleteMyPrivateOfferingNote,
  updateMyPrivateOfferingNote,
  updatePrivateOfferingNoteBodySchema,
} from '@/modules/giving';

export const PATCH = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, updatePrivateOfferingNoteBodySchema);
  return jsonOk(await updateMyPrivateOfferingNote(ctx, id, body), ctx.requestId);
});

export const DELETE = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  return jsonOk(await deleteMyPrivateOfferingNote(ctx, id), ctx.requestId);
});
