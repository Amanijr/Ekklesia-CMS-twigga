import { getEnv } from '@/platform/config';

export type SendlyErrorBody = {
  error?: {
    code?: string;
    message?: string;
    retryable?: boolean;
  };
};

export type SendlyRequestResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      error: string;
      retryable: boolean;
      retryAfterMs?: number;
    };

/** Server-only Sendly key. Accepts SENDLY_API_KEY or the docs alias SENDLY_KEY. */
export function sendlyApiKey(): string | undefined {
  const env = getEnv();
  return env.SENDLY_API_KEY ?? env.SENDLY_KEY;
}

export function sendlyConfigured(): boolean {
  return Boolean(sendlyApiKey());
}

export function sendlyBaseUrl(): string {
  return getEnv().SENDLY_BASE_URL.replace(/\/$/, '');
}

export function sendlyErrorMessage(
  status: number,
  json: SendlyErrorBody,
  raw: string,
): string {
  const code = json.error?.code;
  const message = json.error?.message ?? `http_${status}:${raw.slice(0, 200)}`;
  return `${code ? `${code}: ` : ''}${message}`.slice(0, 300);
}

export async function sendlyRequest<T>(input: {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
  apiKey?: string;
  baseUrl?: string;
}): Promise<SendlyRequestResult<T>> {
  const apiKey = input.apiKey ?? sendlyApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 0,
      error: 'sendly_not_configured',
      retryable: false,
    };
  }

  let last: SendlyRequestResult<T> = {
    ok: false,
    status: 0,
    error: 'sendly_request_failed',
    retryable: true,
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    last = await sendlyOnce<T>(apiKey, input);
    if (last.ok || !last.retryable || attempt === 2) return last;
    await sleep(last.retryAfterMs ?? 250 * 2 ** attempt);
  }
  return last;
}

async function sendlyOnce<T>(
  apiKey: string,
  input: {
    method: 'GET' | 'POST';
    path: string;
    body?: unknown;
    idempotencyKey?: string;
    timeoutMs?: number;
    baseUrl?: string;
  },
): Promise<SendlyRequestResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 15_000);
  try {
    const baseUrl = (input.baseUrl ?? sendlyBaseUrl()).replace(/\/$/, '');
    const res = await fetch(`${baseUrl}${input.path}`, {
      method: input.method,
      headers: {
        authorization: `Bearer ${apiKey}`,
        ...(input.body !== undefined
          ? { 'content-type': 'application/json' }
          : {}),
        ...(input.idempotencyKey
          ? { 'idempotency-key': input.idempotencyKey.slice(0, 255) }
          : {}),
      },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: T & SendlyErrorBody = {} as T & SendlyErrorBody;
    try {
      json = text ? (JSON.parse(text) as T & SendlyErrorBody) : json;
    } catch {
      /* non-json */
    }
    if (!res.ok) {
      const retryAfter = Number(res.headers.get('retry-after'));
      return {
        ok: false,
        status: res.status,
        error: sendlyErrorMessage(res.status, json, text),
        retryable:
          json.error?.retryable ?? (res.status >= 500 || res.status === 429),
        retryAfterMs:
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter, 5) * 1000
            : undefined,
      };
    }
    return { ok: true, status: res.status, data: json };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 0, error: message, retryable: true };
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
