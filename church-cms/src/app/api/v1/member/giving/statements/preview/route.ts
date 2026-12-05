import { withApiHandler, parseQuery, REQUEST_ID_HEADER } from '@/platform/http';
import {
  previewMyGivingStatement,
  statementPeriodQuerySchema,
} from '@/modules/giving';

/** Preview official gifts in a period without persisting. */
export const GET = withApiHandler(async (ctx, request) => {
  const query = parseQuery(new URL(request.url), statementPeriodQuerySchema);
  const result = await previewMyGivingStatement(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
