import {
  withPlatformApiHandler,
  REQUEST_ID_HEADER,
} from '@/platform/http';
import {
  listDirectoryAccounts,
  listDirectoryAccountsQuerySchema,
} from '@/modules/platform-ops';

export const GET = withPlatformApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const query = listDirectoryAccountsQuerySchema.parse({
    q: url.searchParams.get('q') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    churchId: url.searchParams.get('churchId') ?? undefined,
    includeDeleted: url.searchParams.get('includeDeleted') ?? undefined,
    limit: url.searchParams.get('limit') ?? undefined,
  });
  const result = await listDirectoryAccounts(ctx, query);
  return Response.json(result, {
    headers: { [REQUEST_ID_HEADER]: ctx.requestId },
  });
});
