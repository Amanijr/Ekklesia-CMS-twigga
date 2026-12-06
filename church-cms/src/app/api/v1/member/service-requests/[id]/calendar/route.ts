import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { getServiceRequestIcs } from '@/modules/member-services';

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const result = await getServiceRequestIcs(ctx, id);
  const url = new URL(request.url);
  if (url.searchParams.get('format') === 'json') {
    return Response.json(
      {
        googleCalendarUrl: result.googleCalendarUrl,
        filename: result.filename,
      },
      { headers: { [REQUEST_ID_HEADER]: ctx.requestId } },
    );
  }
  return new Response(result.body, {
    status: 200,
    headers: {
      [REQUEST_ID_HEADER]: ctx.requestId,
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
    },
  });
});
