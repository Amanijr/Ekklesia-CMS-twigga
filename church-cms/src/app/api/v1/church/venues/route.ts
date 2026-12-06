import {
  withApiHandler,
  parseJsonBody,
  jsonOk,
  jsonCreated,
} from '@/platform/http';
import {
  createChurchVenue,
  createVenueBodySchema,
  listChurchVenues,
} from '@/modules/pastoral/venues';

export const GET = withApiHandler(async (ctx, request) => {
  const url = new URL(request.url);
  const activeOnly = url.searchParams.get('activeOnly') === 'true';
  return jsonOk(await listChurchVenues(ctx, { activeOnly }), ctx.requestId);
});

export const POST = withApiHandler(async (ctx, request) => {
  const body = await parseJsonBody(request, createVenueBodySchema);
  const venue = await createChurchVenue(ctx, body);
  return jsonCreated(
    venue,
    ctx.requestId,
    `/api/v1/church/venues/${venue.id}`,
  );
});
