import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';

import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import {
  pinRecoveryTokens,
  userAccounts,
} from '@/modules/people/db-schema';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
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
  const host = process.env.AUTH_SMTP_HOST?.trim();
  const user = process.env.AUTH_SMTP_USER?.trim();
  const pass = process.env.AUTH_SMTP_PASS?.trim();
  const from =
    process.env.AUTH_EMAIL_FROM?.trim() || user || 'noreply@localhost';
  if (!host || !user || !pass) return;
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
    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    });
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

  const db = getDb();
  const [account] = body.email
    ? await db
        .select({
          id: userAccounts.id,
          email: userAccounts.email,
          phoneE164: userAccounts.phoneE164,
          status: userAccounts.status,
        })
        .from(userAccounts)
        .where(
          and(eq(userAccounts.email, body.email), isNull(userAccounts.deletedAt)),
        )
        .limit(1)
    : await db
        .select({
          id: userAccounts.id,
          email: userAccounts.email,
          phoneE164: userAccounts.phoneE164,
          status: userAccounts.status,
        })
        .from(userAccounts)
        .where(
          and(
            eq(userAccounts.phoneE164, body.phoneE164!),
            isNull(userAccounts.deletedAt),
          ),
        )
        .limit(1);

  if (account && isUsableUserAccountStatus(account.status)) {
    const token = newOpaqueToken();
    const tokenHash = hashToken(token);
    await db.insert(pinRecoveryTokens).values({
      id: newId(),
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

  const [row] = await db
    .select({
      id: pinRecoveryTokens.id,
      userAccountId: pinRecoveryTokens.userAccountId,
      usedAt: pinRecoveryTokens.usedAt,
      expiresAt: pinRecoveryTokens.expiresAt,
    })
    .from(pinRecoveryTokens)
    .where(
      and(
        eq(pinRecoveryTokens.tokenHash, tokenHash),
        gt(pinRecoveryTokens.expiresAt, now),
        isNull(pinRecoveryTokens.usedAt),
      ),
    )
    .limit(1);

  if (!row) {
    recordLoginFailure(rateKey);
    throw unauthorized('This reset link is invalid or has expired.');
  }

  const [account] = await db
    .select({ id: userAccounts.id, status: userAccounts.status })
    .from(userAccounts)
    .where(
      and(eq(userAccounts.id, row.userAccountId), isNull(userAccounts.deletedAt)),
    )
    .limit(1);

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

  await db
    .update(pinRecoveryTokens)
    .set({ usedAt: now })
    .where(eq(pinRecoveryTokens.id, row.id));

  // Invalidate any other outstanding recovery tokens for this account.
  await db
    .update(pinRecoveryTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(pinRecoveryTokens.userAccountId, account.id),
        isNull(pinRecoveryTokens.usedAt),
      ),
    );

  clearLoginFailures(rateKey);
  return { reset: true as const };
}
