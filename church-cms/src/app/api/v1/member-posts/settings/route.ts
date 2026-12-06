import {
  withApiHandler,
  jsonOk,
  parseJsonBody,
} from '@/platform/http';
import {
  getMemberPostsSettings,
  updateMemberPostsSettings,
  updateMemberPostsSettingsBodySchema,
} from '@/modules/member-posts';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getMemberPostsSettings(ctx), ctx.requestId);
});

export const PATCH = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(
    request,
    updateMemberPostsSettingsBodySchema,
  );
  return jsonOk(await updateMemberPostsSettings(ctx, body), ctx.requestId);
});
