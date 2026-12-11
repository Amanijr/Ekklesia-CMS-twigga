import { z } from 'zod';

import {
  withPlatformApiHandler,
  parseJsonBody,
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

export const GET = withPlatformApiHandler(async (ctx) => {
  const result = await listIntegrationTests(ctx);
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
