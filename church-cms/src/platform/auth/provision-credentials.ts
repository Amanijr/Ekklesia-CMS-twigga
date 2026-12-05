import { randomInt } from 'node:crypto';

import { hashPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';

import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { account, session, user as authUser } from './db-schema';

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

  const passwordHash = await hashPassword(input.pin);

  await db.insert(authUser).values({
    id: input.userAccountId,
    name: input.displayName,
    email: input.email,
    emailVerified: true,
    phoneNumber: input.phoneE164 ?? null,
    phoneNumberVerified: Boolean(input.phoneE164),
    twoFactorEnabled: input.twoFactorEnabled,
  });

  await db.insert(account).values({
    id: newId(),
    accountId: input.userAccountId,
    providerId: 'credential',
    userId: input.userAccountId,
    password: passwordHash,
  });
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

  const passwordHash = await hashPassword(pin);
  const updated = await db
    .update(account)
    .set({
      password: passwordHash,
      updatedAt: new Date(),
    })
    .where(
      and(eq(account.userId, userAccountId), eq(account.providerId, 'credential')),
    )
    .returning();

  if (updated.length === 0) {
    return false;
  }

  await db.delete(session).where(eq(session.userId, userAccountId));
  return true;
}
