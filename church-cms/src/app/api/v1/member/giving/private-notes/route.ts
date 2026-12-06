import { withApiHandler, parseJsonBody, parseQuery, jsonOk } from '@/platform/http';
import {
  createMyPrivateOfferingNote,
  createPrivateOfferingNoteBodySchema,
  listMyPrivateOfferingNotes,
  listPrivateOfferingNotesQuerySchema,
} from '@/modules/giving';

export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(
    new URL(request.url),
    listPrivateOfferingNotesQuerySchema,
  );
  return jsonOk(await listMyPrivateOfferingNotes(ctx, query), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createPrivateOfferingNoteBodySchema);
  return jsonOk(await createMyPrivateOfferingNote(ctx, body), ctx.requestId);
});
