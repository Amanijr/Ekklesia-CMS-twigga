import { z } from 'zod';
import type { Ctx } from '@/platform/auth/ctx';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import {
  conflict,
  forbidden,
  unauthorized,
  validationFailed,
} from '@/platform/errors';
import { updateCredentialPin } from './provision-credentials';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { listActiveAssignmentsForUser } from '@/modules/access-control/repository';
import { optionalTanzaniaPhoneE164Schema } from '@/platform/phone';
import { getEnv } from '@/platform/config';
import { parseAppLocale } from '@/i18n/config';
import { isUsableUserAccountStatus } from './account-status';
import { userHasAdminDashboardAccess } from './admin-access';
import {
  assertLoginNotRateLimited,
  clearLoginFailures,
  clientIpFromRequest,
  loginRateLimitKey,
  recordLoginFailure,
} from './login-rate-limit';
import {
  findActiveOrganisationUser,
  listEffectiveGrants,
} from './permissions-for-user';
import {
  pinSchema,
  type ChangePinBody,
} from './pin-schemas';
import {
  createTwiggaCmsSession,
  deleteTwiggaCmsSession,
  loadTwiggaCmsSession,
  readTwiggaCmsSessionId,
  twiggaCmsSessionClearCookieHeader,
  twiggaCmsSessionSetCookieHeader,
  updateTwiggaCmsSessionChurch,
} from './twigga-cms-session';
import { deliverAuthOtp } from './otp-delivery';
import { twiggaSetDocument, twiggaGetDocument } from '@/platform/twigga/document';
import { createHash, randomInt } from 'node:crypto';

export { changePinBodySchema, type ChangePinBody } from './pin-schemas';

export const loginBodySchema = z
  .object({
    email: z.string().email().optional(),
    phoneE164: optionalTanzaniaPhoneE164Schema,
    pin: pinSchema,
  })
  .strict()
  .superRefine((val, ctx) => {
    const hasEmail = Boolean(val.email);
    const hasPhone = Boolean(val.phoneE164);
    if (hasEmail === hasPhone) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter either your phone number or your email — not both.',
        path: hasEmail ? ['email'] : ['phoneE164'],
      });
    }
  });

export const mfaVerifyBodySchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
    trustDevice: z.boolean().optional(),
  })
  .strict();

export const activeChurchBodySchema = z
  .object({
    churchId: z.guid(),
  })
  .strict();

export type LoginBody = z.infer<typeof loginBodySchema>;
export type MfaVerifyBody = z.infer<typeof mfaVerifyBodySchema>;
export type ActiveChurchBody = z.infer<typeof activeChurchBodySchema>;

/**
 * Session identity for the current actor.
 * Returns actor + active church + role assignments + effective permissions.
 */
export async function getAuthMe(ctx: Ctx) {
  const db = getDb();
  const env = getEnv();

  let church:
    | {
        id: string;
        name: string;
        shortName: string | null;
        displayName: string | null;
        slug: string;
        timezone: string;
        defaultLocale: string;
      }
    | undefined;
  let settingsRaw: Record<string, unknown> = {};
  let orgUser:
    | {
        id: string;
        personId: string | null;
        status: string;
        onboardingCompletedAt: Date | null;
      }
    | undefined;
  let personLocaleRow: { preferredLocale: string } | undefined;
  let personNameRow:
    | { displayName: string | null; fullName: string | null }
    | undefined;

  const { findIdentityAccountById } = await import('./identity-twigga');
    const { twiggaGetDocument, twiggaQueryDocuments } = await import(
      '@/platform/twigga/document'
    );
    const { churchCollection } = await import('@/platform/db/tenant-docs');
    const account =
      (await findIdentityAccountById(ctx.actor.userAccountId)) ?? undefined;
    const profile = await twiggaGetDocument(
      churchCollection(ctx.churchId, 'church_profile'),
      'self',
    );
    if (profile && !profile.deletedAt) {
      church = {
        id: ctx.churchId,
        name: String(profile.name ?? ''),
        shortName: typeof profile.shortName === 'string' ? profile.shortName : null,
        displayName:
          typeof profile.displayName === 'string' ? profile.displayName : null,
        slug: String(profile.slug ?? ''),
        timezone: String(profile.timezone ?? 'Africa/Dar_es_Salaam'),
        defaultLocale: String(profile.defaultLocale ?? 'sw'),
      };
    }
    const settingsDoc = await twiggaGetDocument(
      churchCollection(ctx.churchId, 'church_settings'),
      'self',
    );
    if (
      settingsDoc &&
      !settingsDoc.deletedAt &&
      settingsDoc.settings &&
      typeof settingsDoc.settings === 'object' &&
      !Array.isArray(settingsDoc.settings)
    ) {
      settingsRaw = settingsDoc.settings as Record<string, unknown>;
    }
    const orgRows = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'organisation_users'),
      { limit: 200 },
    );
    const orgMatch = orgRows.find(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.userAccountId) === ctx.actor.userAccountId &&
        String(r.fields.churchId) === ctx.churchId,
    );
    if (orgMatch) {
      orgUser = {
        id: String(orgMatch.fields.id ?? orgMatch.id),
        personId:
          typeof orgMatch.fields.personId === 'string'
            ? orgMatch.fields.personId
            : null,
        status: String(orgMatch.fields.status ?? 'active'),
        onboardingCompletedAt:
          typeof orgMatch.fields.onboardingCompletedAt === 'string'
            ? new Date(orgMatch.fields.onboardingCompletedAt)
            : null,
      };
    }
    const personIdLookup = ctx.actor.personId ?? orgUser?.personId ?? null;
    if (personIdLookup) {
      const person = await twiggaGetDocument(
        churchCollection(ctx.churchId, 'people'),
        personIdLookup,
      );
      if (person && !person.deletedAt) {
        personLocaleRow = {
          preferredLocale: String(person.preferredLocale ?? 'sw'),
        };
        personNameRow = {
          displayName:
            typeof person.displayName === 'string' ? person.displayName : null,
          fullName: typeof person.fullName === 'string' ? person.fullName : null,
        };
      }
    }
  const logoMediaId = readLogoMediaId(settingsRaw);
  const config = resolveChurchSettings(settingsRaw);
  const coverMediaId = config.branding.coverMediaId;

  const personId = ctx.actor.personId ?? orgUser?.personId ?? null;

  const assignments = await listActiveAssignmentsForUser(
    db,
    ctx,
    ctx.actor.userAccountId,
  );

  const mfaRequired = await userHasAdminDashboardAccess(
    db,
    ctx.actor.userAccountId,
    ctx.churchId,
  );

  const authMode =
    env.ALLOW_DEV_AUTH === '1' && process.env.NODE_ENV !== 'production'
      ? 'session_or_dev_headers'
      : 'session';

  // UI cookie sync must follow the person's preferredLocale — not Accept-Language
  // (ctx.locale), which was overwriting EN↔SW switches back to browser default.
  const locale = personLocaleRow
    ? parseAppLocale(personLocaleRow.preferredLocale, ctx.locale)
    : parseAppLocale(church?.defaultLocale, ctx.locale);

  return {
    actor: {
      userAccountId: ctx.actor.userAccountId,
      personId,
      email: account?.email ?? ctx.actor.email ?? null,
      phoneE164: account?.phoneE164 ?? null,
      status: account?.status ?? null,
    },
    church: church
      ? {
          id: church.id,
          name: church.name,
          shortName: church.shortName ?? null,
          displayName: church.displayName ?? null,
          slug: church.slug,
          timezone: church.timezone,
          defaultLocale: church.defaultLocale,
          logoMediaId,
          logoUrl: churchLogoContentUrl(logoMediaId),
          coverMediaId,
          coverUrl: churchLogoContentUrl(coverMediaId),
          config,
        }
      : {
          id: ctx.churchId,
          name: null,
          shortName: null,
          displayName: null,
          slug: null,
          timezone: null,
          defaultLocale: null,
          logoMediaId: null,
          logoUrl: null,
          coverMediaId: null,
          coverUrl: null,
          config: null,
        },
    person: personNameRow
      ? {
          displayName: personNameRow.displayName,
          fullName: personNameRow.fullName,
        }
      : null,
    organisationUser: orgUser
      ? {
          id: orgUser.id,
          personId: orgUser.personId,
          status: orgUser.status,
          onboardingCompleted: Boolean(orgUser.onboardingCompletedAt),
          onboardingCompletedAt:
            orgUser.onboardingCompletedAt?.toISOString() ?? null,
        }
      : null,
    roles: assignments.map((a) => ({
      assignmentId: a.assignmentId,
      roleId: a.roleId,
      code: a.roleCode,
      name: a.roleName,
      scopeType: a.scopeType,
      organisationalUnitId: a.organisationalUnitId,
    })),
    permissions: [...ctx.permissions].sort(),
    locale,
    authMode,
    mfaRequired,
    isPlatformOperator: ctx.isPlatformOperator === true,
    user: { isPlatformOperator: ctx.isPlatformOperator === true },
  };
}

/**
 * Email+PIN or phone+PIN sign-in.
 * Admins with twoFactorEnabled get `{ twoFactorRedirect: true }` (no session yet).
 * Disabled / pending accounts and brute-force attempts are refused here (ADR-0002).
 */
export async function loginWithPin(
  request: Request,
  body: LoginBody,
): Promise<Response> {
  const rateKey = loginRateLimitKey({
    email: body.email,
    phoneE164: body.phoneE164,
    clientIp: clientIpFromRequest(request),
  });
  assertLoginNotRateLimited(rateKey);

  const db = getDb();
  const { findIdentityAccountByEmailOrPhone } = await import(
      './identity-twigga'
    );
    const accountRow =
      (await findIdentityAccountByEmailOrPhone({
        email: body.email,
        phoneE164: body.phoneE164,
      })) ?? undefined;

  if (accountRow && !isUsableUserAccountStatus(accountRow.status)) {
    recordLoginFailure(rateKey);
    throw unauthorized('Invalid phone/email or PIN.');
  }

  return loginWithPinViaTwiggaCms(request, body, rateKey, accountRow?.id);
}

async function loginWithPinViaTwiggaCms(
  request: Request,
  body: LoginBody,
  rateKey: string,
  knownAccountId: string | undefined,
): Promise<Response> {
  const db = getDb();
  const userAccountId = knownAccountId;
  if (!userAccountId) {
    recordLoginFailure(rateKey);
    throw unauthorized('Invalid phone/email or PIN.');
  }

  let membershipChurchId: string | null = null;

  const { getCredentialTwigga } = await import('./credentials-twigga');
    const { findFirstActiveOrganisationForUserTwigga } = await import(
      '@/modules/people/organisation-users-twigga'
    );
    const cred = await getCredentialTwigga(userAccountId);
    const hash = cred?.passwordHash;
    const twoFactorEnabled = Boolean(cred?.twoFactorEnabled);
    const membership = await findFirstActiveOrganisationForUserTwigga(
      userAccountId,
    );
    membershipChurchId = membership?.churchId ?? null;

  const pinOk =
    Boolean(hash) &&
    (await (await import('./pin-hash')).verifyPinTwigga(hash!, body.pin));
  if (!pinOk) {
    recordLoginFailure(rateKey);
    throw unauthorized('Invalid phone/email or PIN.');
  }

  const { token, session } = await createTwiggaCmsSession({
    userAccountId,
    activeChurchId: membershipChurchId,
    twoFactorEnabled,
    mfaCompleted: !twoFactorEnabled,
  });

  clearLoginFailures(rateKey);

  if (twoFactorEnabled) {
    return new Response(
      JSON.stringify({ twoFactorRedirect: true }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': twiggaCmsSessionSetCookieHeader(token),
        },
      },
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      userAccountId: session.userAccountId,
      activeChurchId: session.activeChurchId,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': twiggaCmsSessionSetCookieHeader(token),
      },
    },
  );
}

export const MFA_OTP_TTL_MS = 5 * 60 * 1000;
export const MFA_OTP_RESEND_COOLDOWN_MS = 30_000;

export type IssueMfaOtpResult = {
  delivered: boolean;
  deliveryError?: string;
  expiresAtMs: number;
};

/**
 * Issue a fresh MFA OTP for a PIN-complete session awaiting verification.
 * Never returns the OTP. Used by member verify and platform operator assist.
 */
export async function issueMfaOtpForSessionId(
  sessionId: string,
): Promise<IssueMfaOtpResult> {
  const session = await loadTwiggaCmsSession(sessionId);
  if (!session || !session.twoFactorEnabled || session.mfaCompleted) {
    throw unauthorized();
  }
  if (session.expiresAtMs <= Date.now()) {
    throw unauthorized('Session expired.');
  }

  const existing = await twiggaGetDocument('identity/mfa_challenges', sessionId);
  const lastSent =
    typeof existing?.lastSentAtMs === 'number' ? existing.lastSentAtMs : 0;
  if (lastSent > 0 && Date.now() - lastSent < MFA_OTP_RESEND_COOLDOWN_MS) {
    throw conflict('Wait before requesting another code.');
  }

  const { findIdentityAccountById } = await import('./identity-twigga');
  const account = await findIdentityAccountById(session.userAccountId);
  if (!account) throw unauthorized();

  const code = String(randomInt(100000, 999999));
  const codeHash = createHash('sha256').update(code).digest('hex');
  const expiresAtMs = Date.now() + MFA_OTP_TTL_MS;
  const lastSentAtMs = Date.now();
  const baseFields = {
    userAccountId: session.userAccountId,
    codeHash,
    expiresAtMs,
    lastSentAtMs,
  };
  await twiggaSetDocument('identity/mfa_challenges', sessionId, baseFields);

  const delivered = await deliverAuthOtp({
    userId: session.userAccountId,
    email: account.email,
    phoneNumber: account.phoneE164,
    otp: code,
  });
  if (delivered.ok && delivered.sendlyVerificationId) {
    await twiggaSetDocument('identity/mfa_challenges', sessionId, {
      ...baseFields,
      sendlyVerificationId: delivered.sendlyVerificationId,
    });
  }

  return {
    delivered: delivered.ok,
    deliveryError: delivered.ok ? undefined : delivered.error,
    expiresAtMs,
  };
}

/** Send MFA OTP after PIN challenge (admin). */
export async function sendMfaOtp(request: Request): Promise<Response> {
  return sendMfaOtpViaTwiggaCms(request);
}

async function sendMfaOtpViaTwiggaCms(request: Request): Promise<Response> {
  const sessionId = readTwiggaCmsSessionId(request);
  if (!sessionId) throw unauthorized();
  await issueMfaOtpForSessionId(sessionId);
  return Response.json({ ok: true });
}

/** Verify MFA OTP and establish full session. */
export async function verifyMfaOtp(
  request: Request,
  body: MfaVerifyBody,
): Promise<Response> {
  return verifyMfaOtpViaTwiggaCms(request, body);
}

async function verifyMfaOtpViaTwiggaCms(
  request: Request,
  body: MfaVerifyBody,
): Promise<Response> {
  const sessionId = readTwiggaCmsSessionId(request);
  if (!sessionId) throw unauthorized();
  const session = await loadTwiggaCmsSession(sessionId);
  if (!session || !session.twoFactorEnabled) throw unauthorized();

  const challenge = await twiggaGetDocument('identity/mfa_challenges', sessionId);
  if (!challenge || typeof challenge.codeHash !== 'string') {
    throw unauthorized('Invalid or expired code.');
  }
  if (
    typeof challenge.expiresAtMs === 'number' &&
    challenge.expiresAtMs <= Date.now()
  ) {
    throw unauthorized('Invalid or expired code.');
  }
  const codeHash = createHash('sha256').update(body.code).digest('hex');
  if (codeHash !== challenge.codeHash) {
    throw unauthorized('Invalid or expired code.');
  }
  if (typeof challenge.sendlyVerificationId === 'string') {
    const { confirmSendlyVerification } = await import(
      '@/platform/notify/sendly-verify'
    );
    await confirmSendlyVerification(challenge.sendlyVerificationId).catch(
      () => undefined,
    );
  }

  const { token } = await createTwiggaCmsSession({
    userAccountId: session.userAccountId,
    activeChurchId: session.activeChurchId,
    twoFactorEnabled: true,
    mfaCompleted: true,
  });
  await deleteTwiggaCmsSession(sessionId);

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': twiggaCmsSessionSetCookieHeader(token),
    },
  });
}

/** Sign-out; clears Better Auth or Twigga CMS session cookie. */
export async function logout(request: Request): Promise<Response> {
  const sessionId = readTwiggaCmsSessionId(request);
  if (sessionId) await deleteTwiggaCmsSession(sessionId);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': twiggaCmsSessionClearCookieHeader(),
    },
  });
}

/**
 * Authenticated member/admin PIN change. Verifies current PIN, updates hash,
 * and invalidates all sessions (caller must sign in again).
 */
export async function changePin(ctx: Ctx, body: ChangePinBody) {
  const db = getDb();
  const userId = ctx.actor.userAccountId;

  const { getCredentialTwigga } = await import('./credentials-twigga');
  const hash = (await getCredentialTwigga(userId))?.passwordHash;
  const ok =
    Boolean(hash) &&
    (await (await import('./pin-hash')).verifyPinTwigga(
      hash!,
      body.currentPin,
    ));

  if (!ok) {
    throw unauthorized('Current PIN is incorrect.');
  }

  const updated = await updateCredentialPin(db, userId, body.newPin);
  if (!updated) {
    throw validationFailed([
      {
        field: 'newPin',
        code: 'no_credentials',
        message: 'Unable to update credentials for this account.',
      },
    ]);
  }

  await writeAudit(db, ctx, {
    action: 'auth.pin.changed',
    entityType: 'user_account',
    entityId: userId,
    metadata: sanitizeAuditMetadata({}),
  });

  return { changed: true as const, sessionsInvalidated: true as const };
}

/**
 * Switch active church on the Better Auth session after membership check.
 * Audited. Returns updated auth/me payload.
 */
export async function setActiveChurch(ctx: Ctx, request: Request, body: ActiveChurchBody) {
  const db = getDb();
  const env = getEnv();
  const orgUser = await findActiveOrganisationUser(
    db,
    body.churchId,
    ctx.actor.userAccountId,
  );
  if (!orgUser) {
    throw forbidden('Not a member of that church');
  }

  const allowDevAuth =
    env.ALLOW_DEV_AUTH === '1' && process.env.NODE_ENV !== 'production';

  const setCookieHeaders: string[] = [];
  let via: 'session' | 'twigga_cms_session' | 'dev_headers' = 'dev_headers';

  const sessionId = readTwiggaCmsSessionId(request);
    if (!sessionId) {
      if (!allowDevAuth) throw unauthorized();
    } else {
      await updateTwiggaCmsSessionChurch(sessionId, body.churchId);
      via = 'twigga_cms_session';
    }
  // Dev headers: no cookie session to update — client switches via x-dev-church-id.

  await writeAudit(db, ctx, {
    action: 'auth.active_church.changed',
    entityType: 'church',
    entityId: body.churchId,
    metadata: {
      previousChurchId: ctx.churchId,
      via,
    },
  });

  const personId = orgUser.personId ?? ctx.actor.personId;
  const grants = await listEffectiveGrants(
    db,
    body.churchId,
    ctx.actor.userAccountId,
    personId,
  );

  const nextCtx: Ctx = {
    ...ctx,
    churchId: body.churchId,
    permissions: new Set(grants.permissions),
    scopesByPermission: grants.scopesByPermission,
    actorHouseholdIds: new Set(grants.actorHouseholdIds),
    actor: {
      ...ctx.actor,
      personId,
    },
  };

  const me = await getAuthMe(nextCtx);
  return { me, setCookieHeaders };
}
