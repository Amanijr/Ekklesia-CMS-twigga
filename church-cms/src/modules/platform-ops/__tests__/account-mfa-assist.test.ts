import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { accountMfaAssistBodySchema } from '../accounts-schemas.ts';
import { mfaResendBlockedMs } from '../account-directory-service.ts';
import {
  decideMfaAssist,
  withoutAuthSecrets,
  type MfaAssistSession,
} from '../mfa-assist-rules.ts';
import { MFA_OTP_RESEND_COOLDOWN_MS } from '@/platform/auth/service';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize.ts';

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function pendingSession(
  overrides: Partial<MfaAssistSession> = {},
): MfaAssistSession {
  return {
    userAccountId: ACCOUNT,
    twoFactorEnabled: true,
    mfaCompleted: false,
    expiresAtMs: Date.now() + 60_000,
    ...overrides,
  };
}

describe('account MFA assist schemas', () => {
  it('requires session id, reason, and operator PIN', () => {
    assert.equal(
      accountMfaAssistBodySchema.safeParse({
        sessionId: 'short',
        reason: 'Valid reason here',
        pin: '1234',
      }).success,
      false,
    );
    assert.equal(
      accountMfaAssistBodySchema.safeParse({
        sessionId: 'a'.repeat(32),
        reason: 'short',
        pin: '1234',
      }).success,
      false,
    );
    assert.equal(
      accountMfaAssistBodySchema.safeParse({
        sessionId: 'a'.repeat(32),
        reason: 'User stuck on verify screen',
      }).success,
      false,
    );
    assert.equal(
      accountMfaAssistBodySchema.safeParse({
        sessionId: 'a'.repeat(32),
        reason: 'User stuck on verify screen',
        pin: '1234',
      }).success,
      true,
    );
  });
});

describe('decideMfaAssist', () => {
  it('allows resend for a pending MFA session owned by the account', () => {
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: ACCOUNT,
      session: pendingSession(),
      nowMs: Date.now(),
      action: 'resend',
    });
    assert.equal(decision.allowed, true);
  });

  it('rejects a challenge belonging to another account', () => {
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: OTHER,
      session: pendingSession({ userAccountId: OTHER }),
      nowMs: Date.now(),
      action: 'resend',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) assert.equal(decision.status, 'not_found');
  });

  it('rejects a missing session', () => {
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: ACCOUNT,
      session: null,
      nowMs: Date.now(),
      action: 'invalidate',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) assert.equal(decision.status, 'not_found');
  });

  it('rejects completed MFA sessions', () => {
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: ACCOUNT,
      session: pendingSession({ mfaCompleted: true }),
      nowMs: Date.now(),
      action: 'invalidate',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) assert.equal(decision.status, 'conflict');
  });

  it('rejects resend on an expired session', () => {
    const now = Date.now();
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: ACCOUNT,
      session: pendingSession({ expiresAtMs: now - 1 }),
      nowMs: now,
      action: 'resend',
    });
    assert.equal(decision.allowed, false);
    if (!decision.allowed) {
      assert.equal(decision.status, 'conflict');
      assert.match(decision.message, /expired/i);
    }
  });

  it('allows invalidate on an expired pending MFA session', () => {
    const now = Date.now();
    const decision = decideMfaAssist({
      accountId: ACCOUNT,
      challengeUserAccountId: ACCOUNT,
      session: pendingSession({ expiresAtMs: now - 1 }),
      nowMs: now,
      action: 'invalidate',
    });
    assert.equal(decision.allowed, true);
  });
});

describe('mfaResendBlockedMs', () => {
  it('returns zero when cooldown elapsed', () => {
    const now = 100_000;
    const last = now - MFA_OTP_RESEND_COOLDOWN_MS - 1;
    assert.equal(mfaResendBlockedMs(last, now), 0);
  });

  it('returns remaining ms inside cooldown window', () => {
    const now = 100_000;
    const last = now - 10_000;
    assert.equal(
      mfaResendBlockedMs(last, now),
      MFA_OTP_RESEND_COOLDOWN_MS - 10_000,
    );
  });

  it('treats missing last send as immediately allowed', () => {
    assert.equal(mfaResendBlockedMs(null, Date.now()), 0);
  });
});

describe('MFA assist secrets', () => {
  it('strips OTP, PIN, hash, and token fields from public payloads', () => {
    const cleaned = withoutAuthSecrets({
      id: ACCOUNT,
      resent: true,
      otp: '123456',
      codeHash: 'abc',
      pin: '1234',
      token: 'raw-cookie',
      delivered: true,
    });
    assert.equal(cleaned.otp, undefined);
    assert.equal(cleaned.codeHash, undefined);
    assert.equal(cleaned.pin, undefined);
    assert.equal(cleaned.token, undefined);
    assert.equal(cleaned.resent, true);
    assert.equal(cleaned.delivered, true);
  });

  it('redacts OTP and PIN keys in audit metadata', () => {
    const out = sanitizeAuditMetadata({
      sessionRef: 'deadbeef',
      otp: '123456',
      pin: '1234',
      codeHash: 'fff',
      delivered: true,
    });
    assert.equal(out.otp, '[redacted]');
    assert.equal(out.pin, '[redacted]');
    assert.equal(out.codeHash, '[redacted]');
    assert.equal(out.sessionRef, 'deadbeef');
    assert.equal(out.delivered, true);
  });
});
