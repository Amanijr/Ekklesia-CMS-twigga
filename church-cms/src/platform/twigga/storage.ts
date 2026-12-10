import { getTwiggaConfig } from './config';
import { getTwiggaAccessToken } from './token';

function retryable(status: number): boolean {
  return status === 429 || status === 502 || status === 503;
}

async function twiggaFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const res = await fetch(url, init);
      if (!retryable(res.status) || attempt === 4) return res;
    } catch (error) {
      lastError = error;
      if (attempt === 4) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error('Twigga request failed');
}

function objectUrl(path: string, contentType?: string): string {
  const cfg = getTwiggaConfig();
  const encoded = path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const base = `${cfg.endpoints.storage}/objects/${cfg.bucketId}/${encoded}`;
  if (!contentType) return base;
  return `${base}?type=${encodeURIComponent(contentType)}`;
}

/** PUT raw bytes into the configured Twigga bucket. */
export async function twiggaPutObject(
  objectPath: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(objectUrl(objectPath, contentType), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
    },
    body: new Uint8Array(bytes),
  });
  if (!res.ok) {
    throw new Error(`Twigga storage PUT failed: HTTP ${res.status}`);
  }
}

/** GET object bytes from Twigga Storage. */
export async function twiggaGetObject(objectPath: string): Promise<Buffer> {
  const token = await getTwiggaAccessToken();
  const res = await twiggaFetch(objectUrl(objectPath), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) {
    const err = new Error('Twigga object not found') as Error & {
      code?: string;
    };
    err.code = 'ENOENT';
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Twigga storage GET failed: HTTP ${res.status}`);
  }
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

/** DELETE object; missing object is OK. */
export async function twiggaDeleteObject(objectPath: string): Promise<void> {
  const token = await getTwiggaAccessToken();
  const cfg = getTwiggaConfig();
  const encoded = objectPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const res = await twiggaFetch(
    `${cfg.endpoints.storage}/buckets/${cfg.bucketId}/objects/${encoded}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(`Twigga storage DELETE failed: HTTP ${res.status}`);
  }
}
