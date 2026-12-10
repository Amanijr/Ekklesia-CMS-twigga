import { normalizeSendlyRecipient } from './sendly-adapter';
import { sendlyConfigured, sendlyRequest } from './sendly-client';

export type SendlyVerifySendResult =
  | { ok: true; verificationId: string }
  | { ok: false; error: string; retryable?: boolean };

/**
 * Deliver a CMS-generated MFA code through Sendly Verify.
 * Uses "your code, your words" so existing OTP checks stay in Ekklesia.
 */
export async function sendSendlyVerification(input: {
  to: string;
  code: string;
  locale?: string | null;
  idempotencyKey: string;
}): Promise<SendlyVerifySendResult> {
  if (!sendlyConfigured()) {
    return { ok: false, error: 'sendly_not_configured', retryable: false };
  }
  const to = normalizeSendlyRecipient(input.to);
  if (!to) return { ok: false, error: 'invalid_phone', retryable: false };
  if (!/^\d{4,10}$/.test(input.code)) {
    return { ok: false, error: 'invalid_code', retryable: false };
  }

  const sw = input.locale === 'sw';
  const result = await sendlyRequest<{ id?: string }>({
    method: 'POST',
    path: '/v1/verifications',
    idempotencyKey: input.idempotencyKey,
    body: {
      to,
      channel: 'sms',
      code: input.code,
      locale: sw ? 'sw' : 'en',
      expires_in: 300,
      message: sw
        ? 'Nambari yako ya {{app_name}} ni {{code}}. Inaisha baada ya dakika {{minutes}}.'
        : 'Your {{app_name}} login code is {{code}}. It expires in {{minutes}} minutes.',
    },
  });
  if (!result.ok) {
    return { ok: false, error: result.error, retryable: result.retryable };
  }
  if (!result.data.id) {
    return { ok: false, error: 'missing_verification_id', retryable: true };
  }
  return { ok: true, verificationId: result.data.id };
}

/** Optional: tell Sendly the CMS accepted its own code, so limits can grow. */
export async function confirmSendlyVerification(
  verificationId: string,
): Promise<void> {
  if (!verificationId.startsWith('vrf_')) return;
  await sendlyRequest({
    method: 'POST',
    path: `/v1/verifications/${verificationId}/confirm`,
  });
}
