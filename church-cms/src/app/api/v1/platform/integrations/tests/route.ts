import { z } from 'zod';

import {
  withPlatformApiHandler,
  parseJsonBody,
  parseQuery,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  listIntegrationTests,
  runIntegrationTest,
} from '@/modules/platform-ops';

const testBodySchema = z
  .object({
    code: z.string().trim().min(1).max(80),
  })
  .strict();

const testHistoryQuerySchema = testBodySchema.partial();

export const GET = withPlatformApiHandler(async (ctx, request) => {
  const { code } = parseQuery(new URL(request.url), testHistoryQuerySchema);
  const result = await listIntegrationTests(ctx, code);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});

export const POST = withPlatformApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, testBodySchema);
  const result = await runIntegrationTest(ctx, body.code);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
