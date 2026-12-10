import { resendConfigured, sendResendEmail } from './resend-email';
import { sendlyConfigured } from './sendly-client';
import { sendSendlyEmail } from './sendly-email';

export type TransactionalEmailResult =
  | { ok: true; providerRef: string }
  | { ok: false; error: string };

/**
 * Transactional email: Resend when configured, then Sendly, then SMTP.
 */
export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey?: string;
}): Promise<TransactionalEmailResult> {
  if (resendConfigured()) {
    return sendResendEmail(input);
  }
  if (sendlyConfigured()) {
    return sendSendlyEmail(input);
  }
  return sendSmtpEmail(input);
}

async function sendSmtpEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<TransactionalEmailResult> {
  const host = process.env.AUTH_SMTP_HOST?.trim();
  const user = process.env.AUTH_SMTP_USER?.trim();
  const pass = process.env.AUTH_SMTP_PASS?.trim();
  const from =
    process.env.AUTH_EMAIL_FROM?.trim() || user || 'noreply@localhost';
  if (!host || !user || !pass) {
    return { ok: false, error: 'smtp_not_configured' };
  }

  try {
    const nodemailer = await import('nodemailer');
    const port = Number(process.env.AUTH_SMTP_PORT || '587');
    const secure =
      process.env.AUTH_SMTP_SECURE === '1' ||
      process.env.AUTH_SMTP_SECURE === 'true' ||
      port === 465;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    const info = await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return {
      ok: true,
      providerRef: String(info.messageId ?? 'smtp'),
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'smtp_send_failed';
    return { ok: false, error: message.slice(0, 200) };
  }
}
