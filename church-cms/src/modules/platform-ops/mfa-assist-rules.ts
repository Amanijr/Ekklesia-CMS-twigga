/**
 * MFA operator-assist decisions. Pure rules so tests can cover association,
 * expiry, and pending-only invalidation without a database.
 */

export type MfaAssistSession = {
  userAccountId: string;
  twoFactorEnabled: boolean;
  mfaCompleted: boolean;
  expiresAtMs: number;
};

export type MfaAssistDecision =
  | { allowed: true }
  | {
      allowed: false;
      status: 'not_found' | 'conflict';
      message: string;
    };

export function decideMfaAssist(input: {
  accountId: string;
  challengeUserAccountId: string | null | undefined;
  session: MfaAssistSession | null;
  nowMs: number;
  action: 'resend' | 'invalidate';
}): MfaAssistDecision {
  if (
    !input.challengeUserAccountId ||
    input.challengeUserAccountId !== input.accountId
  ) {
    return { allowed: false, status: 'not_found', message: 'not_found' };
  }
  if (!input.session || input.session.userAccountId !== input.accountId) {
    return { allowed: false, status: 'not_found', message: 'not_found' };
  }
  if (!input.session.twoFactorEnabled || input.session.mfaCompleted) {
    return {
      allowed: false,
      status: 'conflict',
      message: 'This session is not waiting for MFA verification.',
    };
  }
  if (input.action === 'resend' && input.session.expiresAtMs <= input.nowMs) {
    return {
      allowed: false,
      status: 'conflict',
      message: 'This MFA session has expired.',
    };
  }
  return { allowed: true };
}

const SECRET_KEYS = new Set([
  'otp',
  'code',
  'codeHash',
  'pin',
  'password',
  'token',
  'secret',
]);

/** Strip secrets if a caller accidentally includes them on a public payload. */
export function withoutAuthSecrets(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (SECRET_KEYS.has(key) || /otp|codeHash|password|pin|token|secret/i.test(key)) {
      continue;
    }
    out[key] = value;
  }
  return out;
}
