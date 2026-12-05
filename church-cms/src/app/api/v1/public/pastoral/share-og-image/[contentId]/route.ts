import { withPublicApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { getPastoralShareOgImage } from '@/modules/pastoral';

/**
 * Crawler-safe OG image for /p/[contentId].
 * Serves church logo only (via pastoral_share_og) or redirects to the public brand mark.
 * Never streams post media.
 */
export const GET = withPublicApiHandler(async (request, routeCtx, requestId) => {
  const contentId = (await routeCtx!.params).contentId;
  const result = await getPastoralShareOgImage(contentId);

  if (result.kind === 'missing') {
    return new Response(null, {
      status: 404,
      headers: { [REQUEST_ID_HEADER]: requestId ?? '' },
    });
  }

  if (result.kind === 'fallback') {
    const url = new URL('/brand/ekklesia-mark.png', request.url);
    return Response.redirect(url, 302);
  }

  return new Response(new Uint8Array(result.bytes), {
    status: 200,
    headers: {
      'Content-Type': result.contentType,
      'Cache-Control': 'public, max-age=3600',
      [REQUEST_ID_HEADER]: requestId ?? '',
    },
  });
});
