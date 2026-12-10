import { randomInt } from 'node:crypto';
import type { Db } from '@/platform/db/client';
import {
  provisionCredentialTwigga,
  updateCredentialPinTwigga,
} from './credentials-twigga';

export type ProvisionCredentialInput = {
  userAccountId: string;
  displayName: string;
  email: string;
  phoneE164?: string | null;
  pin: string;
  /** Admins require OTP MFA after PIN. */
  twoFactorEnabled: boolean;
};

const PIN_PATTERN = /^\d{4,8}$/;

export function assertValidMemberPin(pin: string): void {
  if (!PIN_PATTERN.test(pin)) {
    throw new Error('PIN must be 4–8 digits');
  }
}

/** Six-digit member PIN (join approve / admin reset). Never log the result. */
export function generateMemberPin(): string {
  return String(randomInt(100000, 999999));
}

/**
 * Insert Better Auth `user` + credential `account` for an issued PIN.
 * `user.id` must equal `user_accounts.id` (ADR-0002).
 * Never log `pin`.
 */
export async function provisionCredentialAccount(
  db: Db,
  input: ProvisionCredentialInput,
): Promise<void> {
  assertValidMemberPin(input.pin);

  
    await provisionCredentialTwigga(input);
    return;
}

/**
 * Replace the credential PIN for an existing Better Auth user and drop sessions.
 * Returns false when no credential account row exists.
 * Never log `pin`.
 */
export async function updateCredentialPin(
  db: Db,
  userAccountId: string,
  pin: string,
): Promise<boolean> {
  assertValidMemberPin(pin);

  
    return updateCredentialPinTwigga(userAccountId, pin);
}
