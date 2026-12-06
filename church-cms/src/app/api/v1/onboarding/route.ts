import { withApiHandler, jsonOk } from '@/platform/http';
import { completeOnboarding, getOnboardingState } from '@/modules/people';

export const GET = withApiHandler(async (ctx) => {
  return jsonOk(await getOnboardingState(ctx), ctx.requestId);
});

export const POST = withApiHandler(async (ctx) => {
  return jsonOk(await completeOnboarding(ctx), ctx.requestId);
});
