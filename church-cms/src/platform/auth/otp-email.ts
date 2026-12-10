/**
 * MFA OTP email via Sendly when configured, otherwise SMTP.
 * Configure SENDLY_API_KEY or AUTH_SMTP_* in `.env.local` (never commit secrets).
 */

import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { sendTransactionalEmail } from '@/platform/notify/mail';

export type OtpEmailSendResult =
  | { ok: true }
  | { ok: false; error: string };

export async function sendOtpEmail(input: {
  to: string;
  otp: string;
  /** Member-facing product name from church branding (DEC-033). */
  productName?: string;
  /** Recipient preferred locale (`en` | `sw`). */
  locale?: string | null;
}): Promise<OtpEmailSendResult> {
  const productName = input.productName?.trim() || 'Ekklesia';
  const copy = outboundMessages(input.locale);
  const vars = { product: productName, otp: input.otp };
  const result = await sendTransactionalEmail({
    to: input.to,
    subject: fillOutbound(copy.otpEmailSubject, vars),
    text: fillOutbound(copy.otpEmailText, vars),
    html: fillOutbound(copy.otpEmailHtml, vars),
    idempotencyKey: `otp-email:${input.to}:${input.otp}`.slice(0, 255),
  });
  if (result.ok) return { ok: true };
  return { ok: false, error: result.error };
}
