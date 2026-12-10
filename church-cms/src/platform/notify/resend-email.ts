import { getEnv } from '@/platform/config';

export type ResendEmailResult =
  | { ok: true; providerRef: string }
  | { ok: false; error: string };

export function resendConfigured(): boolean {
  return Boolean(getEnv().RESEND_API_KEY);
}

/** Send one transactional email through Resend. */
export async function sendResendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}): Promise<ResendEmailResult> {
  const env = getEnv();
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'resend_not_configured' };

  const from =
    env.RESEND_FROM ??
    process.env.AUTH_EMAIL_FROM?.trim() ??
    'Ekklesia <noreply@ekklessia.app>';

  try {
    const { Resend } = await import('resend');
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send(
      {
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      },
      input.idempotencyKey
        ? { idempotencyKey: input.idempotencyKey.slice(0, 256) }
        : undefined,
    );
    if (error) {
      return { ok: false, error: error.message.slice(0, 200) };
    }
    if (!data?.id) return { ok: false, error: 'missing_email_id' };
    return { ok: true, providerRef: `resend:${data.id}` };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'resend_send_failed';
    return { ok: false, error: message.slice(0, 200) };
  }
}
