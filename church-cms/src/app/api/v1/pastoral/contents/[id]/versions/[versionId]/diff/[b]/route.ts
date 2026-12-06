import { withApiHandler, jsonOk } from '@/platform/http';
import { diffPastoralContentVersions } from '@/modules/pastoral';
import { validationFailed } from '@/platform/errors';

export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const params = await routeCtx!.params;
  const id = params.id;
  const a = Number.parseInt(params.versionId, 10);
  const b = Number.parseInt(params.b, 10);
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw validationFailed([
      {
        field: 'version',
        code: 'invalid',
        message: 'Version path segments must be integers',
      },
    ]);
  }
  return jsonOk(
    await diffPastoralContentVersions(ctx, id, a, b),
    ctx.requestId,
  );
});
