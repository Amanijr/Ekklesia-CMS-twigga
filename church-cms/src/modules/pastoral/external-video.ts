/**
 * Parse YouTube URLs for pastoral external video attachments.
 * Accepts watch, youtu.be, live, shorts, and m.youtube.com forms.
 */
export function parseYouTubeUrl(
  url: string,
): { id: string; url: string } | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const allowed = new Set([
    'youtube.com',
    'm.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
  ]);
  if (!allowed.has(host)) return null;

  let id: string | null = null;

  if (host === 'youtu.be') {
    const pathId = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
    id = pathId || null;
  } else {
    const path = parsed.pathname;
    if (path.startsWith('/watch')) {
      id = parsed.searchParams.get('v');
    } else {
      const live = path.match(/^\/live\/([A-Za-z0-9_-]{6,})/);
      const shorts = path.match(/^\/shorts\/([A-Za-z0-9_-]{6,})/);
      const embed = path.match(/^\/embed\/([A-Za-z0-9_-]{6,})/);
      id = live?.[1] ?? shorts?.[1] ?? embed?.[1] ?? null;
    }
  }

  if (!id || !/^[A-Za-z0-9_-]{6,}$/.test(id)) return null;

  return {
    id,
    url: `https://www.youtube.com/watch?v=${id}`,
  };
}

export function youtubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}
