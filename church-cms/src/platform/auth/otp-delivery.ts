import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DEFAULT_LOCALE, parseAppLocale } from '@/i18n/config';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { getNotifyAdapter } from '@/platform/notify';
import { sendlyConfigured } from '@/platform/notify/sendly-client';
import { sendSendlyVerification } from '@/platform/notify/sendly-verify';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { sendOtpEmail } from './otp-email';

export type OtpDeliveryChannel = 'sms' | 'email' | 'sms+email';

export type OtpDeliveryResult =
  | {
      ok: true;
      channel: OtpDeliveryChannel;
      toMasked: string;
      sendlyVerificationId?: string;
    }
  | { ok: false; error: string };

let lastDevOtp: { otp: string; at: number } | null = null;

function isDevOtpRevealAllowed(): boolean {
  // Opt-in only — real SMS/email tests must not leak the code on screen.
  return (
    process.env.AUTH_OTP_DEV_REVEAL === '1' &&
    process.env.ALLOW_DEV_AUTH === '1' &&
    process.env.NODE_ENV !== 'production'
  );
}

/**
 * Last MFA OTP for local UI only (`AUTH_OTP_DEV_REVEAL=1`, non-production).
 * Never exposed in production.
 */
export function peekDevOtp(sinceMs?: number): string | null {
  if (!isDevOtpRevealAllowed() || !lastDevOtp) return null;
  if (Date.now() - lastDevOtp.at > 5 * 60_000) return null;
  // Never hand back a code from an earlier sign-in (possibly another user's).
  if (sinceMs !== undefined && lastDevOtp.at < sinceMs) return null;
  return lastDevOtp.otp;
}

function rememberDevOtp(otp: string): void {
  if (!isDevOtpRevealAllowed()) return;
  lastDevOtp = { otp, at: Date.now() };
}

function maskDestination(value: string, channel: 'sms' | 'email'): string {
  if (channel === 'sms') {
    return value.length <= 6 ? '***' : `${value.slice(0, 4)}…${value.slice(-2)}`;
  }
  const [local, domain] = value.split('@');
  if (!domain) return '***';
  return `${(local ?? '').slice(0, 2)}…@${domain}`;
}

/**
 * Deliver MFA OTP via SMS and/or email when channels exist.
 * Never logs the OTP. Optional AUTH_OTP_CAPTURE_FILE for automated smoke only.
 */
export async function deliverAuthOtp(input: {
  userId?: string;
  otp: string;
  /** Prefer this phone when present (BA user.phoneNumber). */
  phoneNumber?: string | null;
  email?: string | null;
}): Promise<OtpDeliveryResult> {
  // Better Auth sends OTPs in the background, so record the code before any
  // await — the send-otp route reads it right after Better Auth responds.
  rememberDevOtp(input.otp);

  let accountEmail: string | null = null;
  let accountPhone: string | null = null;
  let baPhone: string | null = null;
  let baEmail: string | null = null;

  if (input.userId) {
    const { findIdentityAccountById } = await import('./identity-twigga');
      const { getCredentialTwigga } = await import('./credentials-twigga');
      const account = await findIdentityAccountById(input.userId);
      const cred = await getCredentialTwigga(input.userId);
      accountEmail = account?.email ?? cred?.email ?? null;
      accountPhone = account?.phoneE164 ?? cred?.phoneE164 ?? null;
      baPhone = cred?.phoneE164 ?? null;
      baEmail = cred?.email ?? null;
  }

  const phone =
    input.phoneNumber?.trim() ||
    baPhone?.trim() ||
    accountPhone?.trim() ||
    null;
  const email =
    input.email?.trim() ||
    baEmail?.trim() ||
    accountEmail?.trim() ||
    null;

  captureOtpForSmoke(input.otp);

  const sent: Array<'sms' | 'email'> = [];
  const masks: string[] = [];
  const errors: string[] = [];
  let sendlyVerificationId: string | undefined;

  const branding = await resolveOtpBranding(input.userId);
  const productName = branding.productName;
  const locale = branding.locale;
  const copy = outboundMessages(locale);
  const vars = { product: productName, otp: input.otp };

  if (phone) {
    const idempotencyKey = `auth-otp-sms:${input.userId ?? phone}:${randomUUID()}`;
    if (sendlyConfigured()) {
      const verified = await sendSendlyVerification({
        to: phone,
        code: input.otp,
        locale,
        idempotencyKey,
      });
      if (verified.ok) {
        sent.push('sms');
        masks.push(maskDestination(phone, 'sms'));
        sendlyVerificationId = verified.verificationId;
      } else {
        const notify = getNotifyAdapter();
        const result = await notify.send({
          channel: 'sms',
          to: phone,
          body: fillOutbound(copy.otpSms, vars),
          idempotencyKey,
        });
        if (result.ok) {
          sent.push('sms');
          masks.push(maskDestination(phone, 'sms'));
        } else {
          errors.push(verified.error || result.error || 'sms_send_failed');
        }
      }
    } else {
      const notify = getNotifyAdapter();
      const result = await notify.send({
        channel: 'sms',
        to: phone,
        body: fillOutbound(copy.otpSms, vars),
        idempotencyKey,
      });
      if (result.ok) {
        sent.push('sms');
        masks.push(maskDestination(phone, 'sms'));
      } else {
        errors.push(result.error || 'sms_send_failed');
      }
    }
  }

  if (email) {
    const emailResult = await deliverOtpEmailChannel(
      email,
      input.otp,
      productName,
      locale,
    );
    if (emailResult.ok) {
      sent.push('email');
      masks.push(maskDestination(email, 'email'));
    } else {
      errors.push(emailResult.error);
    }
  }

  if (sent.length === 0) {
    return {
      ok: false,
      error: errors[0] || 'no_otp_channel',
    };
  }

  const channel: OtpDeliveryChannel =
    sent.length === 2 ? 'sms+email' : sent[0]!;

  return {
    ok: true,
    channel,
    toMasked: masks.join(' · '),
    sendlyVerificationId,
  };
}

async function resolveOtpBranding(
  userId: string | undefined,
): Promise<{ productName: string; locale: string }> {
  const fallback = { productName: 'Ekklesia', locale: DEFAULT_LOCALE };
  if (!userId) return fallback;
  try {
    const { findFirstActiveOrganisationForUserTwigga } = await import(
      '@/modules/people/organisation-users-twigga'
    );
    const { getChurchByIdTwigga, getChurchSettingsTwigga } = await import(
      '@/modules/churches/repository-twigga'
    );
    const { getPersonInChurchTwigga } = await import(
      '@/modules/people/repository-twigga'
    );
    const org = await findFirstActiveOrganisationForUserTwigga(userId);
    if (!org?.churchId) return fallback;
    let locale = DEFAULT_LOCALE;
    let hasPersonLocale = false;
    if (org.personId) {
      const person = await getPersonInChurchTwigga(
        {
          actor: { userAccountId: userId, personId: org.personId },
          churchId: org.churchId,
          requestId: 'otp-branding',
          locale: 'en',
          permissions: new Set(),
        },
        org.personId,
      );
      if (person?.preferredLocale) {
        locale = parseAppLocale(person.preferredLocale);
        hasPersonLocale = true;
      }
    }
    const church = await getChurchByIdTwigga(org.churchId);
    if (!hasPersonLocale && church?.defaultLocale) {
      locale = parseAppLocale(church.defaultLocale);
    }
    const settings = await getChurchSettingsTwigga({
      actor: { userAccountId: userId },
      churchId: org.churchId,
      requestId: 'otp-branding',
      locale: 'en',
      permissions: new Set(),
    });
    const productName = resolveChurchSettings(
      (settings?.settings as Record<string, unknown> | undefined) ?? {},
    ).branding.productName;
    return { productName, locale };
  } catch {
    return fallback;
  }
}

async function deliverOtpEmailChannel(
  email: string,
  otp: string,
  productName: string,
  locale: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Real Sendly/SMTP when configured, or when the stub is explicitly off.
  if (
    sendlyConfigured() ||
    Boolean(process.env.RESEND_API_KEY) ||
    process.env.AUTH_EMAIL_OTP_STUB === '0'
  ) {
    return sendOtpEmail({ to: email, otp, productName, locale });
  }

  // Dev stub — does not include OTP in logs.
  console.info(
    `[auth:email-otp-stub] sent to ${maskDestination(email, 'email')}`,
  );
  return { ok: true };
}

function captureOtpForSmoke(otp: string): void {
  const path = process.env.AUTH_OTP_CAPTURE_FILE;
  if (!path) return;
  try {
    writeFileSync(path, otp, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Smoke capture is best-effort; never fail delivery because of it.
  }
}
