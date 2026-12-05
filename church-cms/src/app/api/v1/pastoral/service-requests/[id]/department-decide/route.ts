import { withApiHandler, parseJsonBody, jsonOk } from '@/platform/http';
import {
  departmentDecideBodySchema,
  departmentDecideAid,
} from '@/modules/member-services';

export const POST = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const body = await parseJsonBody(request, departmentDecideBodySchema);
  return jsonOk(await departmentDecideAid(ctx, id, body), ctx.requestId);
});
