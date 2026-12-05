import { withApiHandler, parseJsonBody, jsonCreated } from '@/platform/http';
import {
  createProjectCommitmentBodySchema,
  createProjectCommitment,
} from '@/modules/finance';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, createProjectCommitmentBodySchema);
  const commitment = await createProjectCommitment(ctx, id, body);
  return jsonCreated(
    commitment,
    ctx.requestId,
    `/api/v1/projects/${id}/commitments`,
  );
});
