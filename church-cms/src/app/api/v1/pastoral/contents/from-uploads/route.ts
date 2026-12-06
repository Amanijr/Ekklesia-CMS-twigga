import { withApiHandler, parseJsonBody, jsonCreated } from '@/platform/http';
import {
  createDraftsFromUploads,
  createDraftsFromUploadsBodySchema,
} from '@/modules/pastoral';

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createDraftsFromUploadsBodySchema);
  const result = await createDraftsFromUploads(ctx, body.items);
  return jsonCreated(result, ctx.requestId, '/api/v1/pastoral/contents');
});
