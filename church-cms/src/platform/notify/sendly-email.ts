import { getEnv } from '@/platform/config';
import { sendlyConfigured, sendlyRequest } from './sendly-client';

export type SendlyEmailResult =
  | { ok: true; providerRef: string }
  | { ok: false; error: string };

/** Send one transactional e-mail through Sendly. */
export async function sendSendlyEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}): Promise<SendlyEmailResult> {
  if (!sendlyConfigured()) {
    return { ok: false, error: 'sendly_not_configured' };
  }
  const from =
    getEnv().SENDLY_EMAIL_FROM ?? process.env.AUTH_EMAIL_FROM?.trim() ?? undefined;
  const body: Record<string, string> = {
    channel: 'email',
    to: input.to,
    subject: input.subject.slice(0, 300),
    text: input.text.slice(0, 4096),
  };
  if (input.html) body.html = input.html;
  if (from) body.from = from;

  const result = await sendlyRequest<{ id?: string }>({
    method: 'POST',
    path: '/v1/messages',
    body,
    idempotencyKey: input.idempotencyKey,
  });
  if (!result.ok) return { ok: false, error: result.error };
  if (!result.data.id) return { ok: false, error: 'missing_message_id' };
  return { ok: true, providerRef: `sendly:msg:${result.data.id}` };
}
