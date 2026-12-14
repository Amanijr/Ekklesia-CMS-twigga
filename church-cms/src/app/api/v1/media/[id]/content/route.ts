import { withApiHandler, REQUEST_ID_HEADER } from '@/platform/http';
import { getMediaStream, type MediaVariantSize } from '@/modules/media';

const VARIANT_SIZES = new Set<MediaVariantSize>(['thumb', 'card', 'full']);

function parseSizeParam(raw: string | null): MediaVariantSize | undefined {
  if (!raw) return undefined;
  return VARIANT_SIZES.has(raw as MediaVariantSize)
    ? (raw as MediaVariantSize)
    : undefined;
}

export const GET = withApiHandler(async (ctx, request, routeCtx) => {
  const id = (await routeCtx!.params).id;
  const url = new URL(request.url);
  const size = parseSizeParam(url.searchParams.get('size'));
  const rangeHeader = request.headers.get('range');

  const result = await getMediaStream(ctx, id, { rangeHeader, size });

  if (result.kind === 'unsatisfiable') {
    return new Response(null, {
      status: 416,
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes */${result.totalSize}`,
        'Content-Type': result.contentType,
        'Cache-Control': size
          ? 'private, max-age=86400, immutable'
          : 'private, max-age=3600',
        [REQUEST_ID_HEADER]: ctx.requestId,
      },
    });
  }

  const length = result.end - result.start + 1;
  const headers: Record<string, string> = {
    'Accept-Ranges': 'bytes',
    'Content-Type': result.contentType,
    'Content-Length': String(length),
    'Cache-Control': size
      ? 'private, max-age=86400, immutable'
      : 'private, max-age=3600',
    [REQUEST_ID_HEADER]: ctx.requestId,
  };

  if (result.partial) {
    headers['Content-Range'] =
      `bytes ${result.start}-${result.end}/${result.totalSize}`;
  }

  return new Response(result.stream, {
    status: result.partial ? 206 : 200,
    headers,
  });
});
