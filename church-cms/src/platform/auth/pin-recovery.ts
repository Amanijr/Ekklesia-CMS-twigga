import { createHash, randomBytes } from 'node:crypto';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { getDb } from '@/platform/db/client';
import { getNotifyAdapter } from '@/platform/notify';
import { unauthorized, validationFailed } from '@/platform/errors';
import { isUsableUserAccountStatus } from './account-status';
import {
  assertLoginNotRateLimited,
  clearLoginFailures,
  clientIpFromRequest,
  loginRateLimitKey,
  recordLoginFailure,
} from './login-rate-limit';
import {
  type PinRecoveryConfirmBody,
  type PinRecoveryRequestBody,
} from './pin-recovery-schemas';
import { updateCredentialPin } from './provision-credentials';

export {
  pinRecoveryRequestBodySchema,
  pinRecoveryConfirmBodySchema,
  type PinRecoveryRequestBody,
  type PinRecoveryConfirmBody,
} from './pin-recovery-schemas';

const RECOVERY_TTL_MS = 60 * 60 * 1000; // 1 hour

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

function appOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_ORIGIN?.trim() ||
    'http://localhost:3000'
  );
}

async function sendPlainEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  try {
    const { sendTransactionalEmail } = await import('@/platform/notify/mail');
    await sendTransactionalEmail(input);
  } catch {
    // Soft-fail — request still returns generic success.
  }
}

/**
 * Request a PIN recovery link. Always returns the same opaque success shape
 * to avoid account enumeration. Rate-limited like login.
 */
export async function requestPinRecovery(
  request: Request,
  body: PinRecoveryRequestBody,
): Promise<{ accepted: true }> {
  const rateKey = loginRateLimitKey({
    email: body.email,
    phoneE164: body.phoneE164,
    clientIp: clientIpFromRequest(request),
  });
  assertLoginNotRateLimited(rateKey);
  recordLoginFailure(rateKey); // count requests toward lockout

  let account:
    | {
        id: string;
        email: string | null;
        phoneE164: string | null;
        status: string;
      }
    | undefined;
  const { findIdentityAccountByEmailOrPhone, findIdentityAccountById } =
      await import('./identity-twigga');
    const found = await findIdentityAccountByEmailOrPhone({
      email: body.email,
      phoneE164: body.phoneE164,
    });
    if (found) {
      const full = await findIdentityAccountById(found.id);
      if (full) {
        account = {
          id: full.id,
          email: full.email,
          phoneE164: full.phoneE164,
          status: full.status,
        };
      }
    }

  if (account && isUsableUserAccountStatus(account.status)) {
    const token = newOpaqueToken();
    const tokenHash = hashToken(token);
    const { insertPinRecoveryTokenTwigga } = await import(
        './pin-recovery-twigga'
      );
      await insertPinRecoveryTokenTwigga({
        userAccountId: account.id,
        tokenHash,
        expiresAt: new Date(Date.now() + RECOVERY_TTL_MS),
      });

    const resetUrl = `${appOrigin()}/reset-pin?token=${encodeURIComponent(token)}`;
    const copy = outboundMessages(null);
    const vars = { resetUrl, product: 'Ekklesia' };

    if (account.phoneE164) {
      try {
        const adapter = getNotifyAdapter();
        await adapter.send({
          channel: 'sms',
          to: account.phoneE164,
          body: fillOutbound(copy.pinRecoverySms, vars),
          idempotencyKey: `pin-recovery-sms:${tokenHash.slice(0, 24)}`,
        });
      } catch {
        // soft-fail
      }
    }
    if (account.email && !account.email.endsWith('@phone.users.local')) {
      await sendPlainEmail({
        to: account.email,
        subject: fillOutbound(copy.pinRecoveryEmailSubject, vars),
        text: fillOutbound(copy.pinRecoveryEmailText, vars),
      });
    } else if (
      process.env.NODE_ENV !== 'production' &&
      !account.phoneE164
    ) {
      console.info(
        `[pin-recovery:dev] token issued for account ${account.id.slice(0, 8)}…`,
      );
    }
  }

  return { accepted: true as const };
}

/**
 * Confirm recovery token and set a new PIN. Invalid/expired/used tokens
 * return the same generic error.
 */
export async function confirmPinRecovery(
  request: Request,
  body: PinRecoveryConfirmBody,
): Promise<{ reset: true }> {
  const rateKey = loginRateLimitKey({
    email: 'recovery-confirm',
    clientIp: clientIpFromRequest(request),
  });
  assertLoginNotRateLimited(rateKey);

  const db = getDb();
  const tokenHash = hashToken(body.token);
  const now = new Date();

  const { findValidPinRecoveryTokenTwigga } = await import(
      './pin-recovery-twigga'
    );
  const row = (await findValidPinRecoveryTokenTwigga(tokenHash)) ?? undefined;

  if (!row) {
    recordLoginFailure(rateKey);
    throw unauthorized('This reset link is invalid or has expired.');
  }

  let account: { id: string; status: string } | undefined;
  const { findIdentityAccountById } = await import('./identity-twigga');
    const found = await findIdentityAccountById(row.userAccountId);
    if (found) account = { id: found.id, status: found.status };

  if (!account || !isUsableUserAccountStatus(account.status)) {
    recordLoginFailure(rateKey);
    throw unauthorized('This reset link is invalid or has expired.');
  }

  const updated = await updateCredentialPin(db, account.id, body.pin);
  if (!updated) {
    throw validationFailed([
      {
        field: 'pin',
        code: 'no_credentials',
        message: 'Unable to update credentials for this account.',
      },
    ]);
  }

  const {
      markPinRecoveryUsedTwigga,
      markOutstandingPinRecoveryUsedTwigga,
    } = await import('./pin-recovery-twigga');
    await markPinRecoveryUsedTwigga(tokenHash, now);
    await markOutstandingPinRecoveryUsedTwigga(account.id, now);

  clearLoginFailures(rateKey);
  return { reset: true as const };
}
