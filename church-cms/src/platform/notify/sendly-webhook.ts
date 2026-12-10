import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_SKEW_SECONDS = 5 * 60;

export type SendlyWebhookHeaders = {
  id: string;
  timestamp: string;
  signature: string;
};

/**
 * Verify Standard Webhooks signatures used by Sendly.
 * @see https://docs.usesendly.cc/sms/delivery
 */
export function verifySendlySignature(
  rawBody: string,
  secret: string,
  headers: SendlyWebhookHeaders,
  nowMs = Date.now(),
): boolean {
  if (!headers.id || !headers.timestamp || !headers.signature) return false;
  const ts = Number(headers.timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowMs / 1000 - ts) > MAX_SKEW_SECONDS) return false;

  const key = decodeWebhookSecret(secret);
  if (!key) return false;
  const expected =
    'v1,' +
    createHmac('sha256', key)
      .update(`${headers.id}.${headers.timestamp}.${rawBody}`)
      .digest('base64');

  return headers.signature.split(' ').some((part) => safeEqual(part, expected));
}

export function sendlyMessageIdFromEvent(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const record = data as Record<string, unknown>;
  if (typeof record.id === 'string' && record.id.startsWith('msg_')) {
    return record.id;
  }
  if (typeof record.message_id === 'string') return record.message_id;
  const nested = record.message;
  if (nested && typeof nested === 'object') {
    const id = (nested as { id?: unknown }).id;
    if (typeof id === 'string') return id;
  }
  return undefined;
}

export function sendlyErrorFromEvent(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const error = (data as { error?: unknown }).error;
  if (!error || typeof error !== 'object') return undefined;
  const code = (error as { code?: unknown }).code;
  const message = (error as { message?: unknown }).message;
  if (typeof code === 'string' && typeof message === 'string') {
    return `${code}: ${message}`.slice(0, 500);
  }
  if (typeof code === 'string') return code;
  if (typeof message === 'string') return message.slice(0, 500);
  return undefined;
}

function decodeWebhookSecret(secret: string): Buffer | null {
  const raw = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  try {
    const decoded = Buffer.from(raw, 'base64');
    return decoded.length > 0 ? decoded : Buffer.from(raw, 'utf8');
  } catch {
    return Buffer.from(raw, 'utf8');
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
