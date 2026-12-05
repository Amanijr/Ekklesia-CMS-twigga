import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { getMyGivingStatementPdf } from '@/modules/giving';

/** Download PDF for a previously generated statement (self-only). */
export const GET = withApiHandler(async (ctx, _request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const { bytes, filename } = await getMyGivingStatementPdf(ctx, id);
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      [REQUEST_ID_HEADER]: ctx.requestId,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
});
