import { and, eq, isNull } from 'drizzle-orm';
import { verifyPassword } from 'better-auth/crypto';
import { z } from 'zod';

import type { Ctx } from '@/platform/auth/ctx';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import {
  forbidden,
  unauthorized,
  validationFailed,
} from '@/platform/errors';
import { account } from './db-schema';
import { updateCredentialPin } from './provision-credentials';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { churches, churchSettings } from '@/modules/churches/db-schema';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { listActiveAssignmentsForUser } from '@/modules/access-control/repository';
import { organisationUsers, people, userAccounts } from '@/modules/people/db-schema';
import { optionalTanzaniaPhoneE164Schema } from '@/platform/phone';
import { getEnv } from '@/platform/config';
import { parseAppLocale } from '@/i18n/config';
import { isUsableUserAccountStatus } from './account-status';
import { getAuth } from './better-auth';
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
  changePinBodySchema,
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
import { user as baUser } from './db-schema';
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

  const [account] = await db
    .select({
      id: userAccounts.id,
      email: userAccounts.email,
      phoneE164: userAccounts.phoneE164,
      status: userAccounts.status,
    })
    .from(userAccounts)
    .where(
      and(eq(userAccounts.id, ctx.actor.userAccountId), isNull(userAccounts.deletedAt)),
    )
    .limit(1);

  const [church] = await db
    .select({
      id: churches.id,
      name: churches.name,
      shortName: churches.shortName,
      displayName: churches.displayName,
      slug: churches.slug,
      timezone: churches.timezone,
      defaultLocale: churches.defaultLocale,
    })
    .from(churches)
    .where(and(eq(churches.id, ctx.churchId), isNull(churches.deletedAt)))
    .limit(1);

  const [settingsRow] = church
    ? await db
        .select({ settings: churchSettings.settings })
        .from(churchSettings)
        .where(
          and(
            eq(churchSettings.churchId, ctx.churchId),
            isNull(churchSettings.deletedAt),
          ),
        )
        .limit(1)
    : [];
  const settingsRaw =
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const logoMediaId = readLogoMediaId(settingsRaw);
  const config = resolveChurchSettings(settingsRaw);
  const coverMediaId = config.branding.coverMediaId;

  const [orgUser] = await db
    .select({
      id: organisationUsers.id,
      personId: organisationUsers.personId,
      status: organisationUsers.status,
      onboardingCompletedAt: organisationUsers.onboardingCompletedAt,
    })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.churchId, ctx.churchId),
        eq(organisationUsers.userAccountId, ctx.actor.userAccountId),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);

  const personId = ctx.actor.personId ?? orgUser?.personId ?? null;
  const [personLocaleRow] = personId
    ? await db
        .select({ preferredLocale: people.preferredLocale })
        .from(people)
        .where(and(eq(people.id, personId), isNull(people.deletedAt)))
        .limit(1)
    : [];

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
  const [accountRow] = body.email
    ? await db
        .select({
          id: userAccounts.id,
          status: userAccounts.status,
        })
        .from(userAccounts)
        .where(
          and(
            eq(userAccounts.email, body.email),
            isNull(userAccounts.deletedAt),
          ),
        )
        .limit(1)
    : await db
        .select({
          id: userAccounts.id,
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

  if (accountRow && !isUsableUserAccountStatus(accountRow.status)) {
    recordLoginFailure(rateKey);
    throw unauthorized('Invalid phone/email or PIN.');
  }

  if (getEnv().AUTH_PROVIDER === 'twigga') {
    return loginWithPinViaTwiggaCms(request, body, rateKey, accountRow?.id);
  }

  const auth = getAuth();
  const response = body.email
    ? await auth.api.signInEmail({
        body: {
          email: body.email,
          password: body.pin,
        },
        headers: request.headers,
        asResponse: true,
      })
    : await auth.api.signInPhoneNumber({
        body: {
          phoneNumber: body.phoneE164!,
          password: body.pin,
        },
        headers: request.headers,
        asResponse: true,
      });

  if (!response.ok) {
    recordLoginFailure(rateKey);
    return response;
  }

  clearLoginFailures(rateKey);
  return response;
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

  const [cred] = await db
    .select({ password: account.password })
    .from(account)
    .where(
      and(
        eq(account.userId, userAccountId),
        eq(account.providerId, 'credential'),
      ),
    )
    .limit(1);
  const hash = cred?.password;
  const pinOk =
    Boolean(hash) &&
    (await verifyPassword({ hash: hash!, password: body.pin }));
  if (!pinOk) {
    recordLoginFailure(rateKey);
    throw unauthorized('Invalid phone/email or PIN.');
  }

  const [baUserRow] = await db
    .select({ twoFactorEnabled: baUser.twoFactorEnabled })
    .from(baUser)
    .where(eq(baUser.id, userAccountId))
    .limit(1);
  const twoFactorEnabled = Boolean(baUserRow?.twoFactorEnabled);

  const [membership] = await db
    .select({ churchId: organisationUsers.churchId })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.userAccountId, userAccountId),
        eq(organisationUsers.status, 'active'),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);

  const { token, session } = await createTwiggaCmsSession({
    userAccountId,
    activeChurchId: membership?.churchId ?? null,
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

/** Send MFA OTP after PIN challenge (admin). */
export async function sendMfaOtp(request: Request): Promise<Response> {
  if (getEnv().AUTH_PROVIDER === 'twigga') {
    return sendMfaOtpViaTwiggaCms(request);
  }
  const auth = getAuth();
  return auth.api.sendTwoFactorOTP({
    body: {},
    headers: request.headers,
    asResponse: true,
  });
}

async function sendMfaOtpViaTwiggaCms(request: Request): Promise<Response> {
  const sessionId = readTwiggaCmsSessionId(request);
  if (!sessionId) throw unauthorized();
  const session = await loadTwiggaCmsSession(sessionId);
  if (!session || !session.twoFactorEnabled || session.mfaCompleted) {
    throw unauthorized();
  }

  const db = getDb();
  const [accountRow] = await db
    .select({
      email: userAccounts.email,
      phoneE164: userAccounts.phoneE164,
    })
    .from(userAccounts)
    .where(
      and(
        eq(userAccounts.id, session.userAccountId),
        isNull(userAccounts.deletedAt),
      ),
    )
    .limit(1);
  if (!accountRow) throw unauthorized();

  const code = String(randomInt(100000, 999999));
  const codeHash = createHash('sha256').update(code).digest('hex');
  await twiggaSetDocument('identity/mfa_challenges', sessionId, {
    userAccountId: session.userAccountId,
    codeHash,
    expiresAtMs: Date.now() + 5 * 60 * 1000,
  });

  await deliverAuthOtp({
    userId: session.userAccountId,
    email: accountRow.email,
    phoneNumber: accountRow.phoneE164,
    otp: code,
  });

  return Response.json({ ok: true });
}

/** Verify MFA OTP and establish full session. */
export async function verifyMfaOtp(
  request: Request,
  body: MfaVerifyBody,
): Promise<Response> {
  if (getEnv().AUTH_PROVIDER === 'twigga') {
    return verifyMfaOtpViaTwiggaCms(request, body);
  }
  const auth = getAuth();
  return auth.api.verifyTwoFactorOTP({
    body: {
      code: body.code,
      trustDevice: body.trustDevice,
    },
    headers: request.headers,
    asResponse: true,
  });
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
  if (getEnv().AUTH_PROVIDER === 'twigga') {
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
  const auth = getAuth();
  return auth.api.signOut({
    headers: request.headers,
    asResponse: true,
  });
}

/**
 * Authenticated member/admin PIN change. Verifies current PIN, updates hash,
 * and invalidates all sessions (caller must sign in again).
 */
export async function changePin(ctx: Ctx, body: ChangePinBody) {
  const db = getDb();
  const userId = ctx.actor.userAccountId;

  const [cred] = await db
    .select({ password: account.password })
    .from(account)
    .where(
      and(eq(account.userId, userId), eq(account.providerId, 'credential')),
    )
    .limit(1);

  const hash = cred?.password;
  const ok =
    Boolean(hash) &&
    (await verifyPassword({ hash: hash!, password: body.currentPin }));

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

  let setCookieHeaders: string[] = [];
  let via: 'session' | 'twigga_cms_session' | 'dev_headers' = 'dev_headers';

  if (env.AUTH_PROVIDER === 'twigga') {
    const sessionId = readTwiggaCmsSessionId(request);
    if (!sessionId) {
      if (!allowDevAuth) throw unauthorized();
    } else {
      await updateTwiggaCmsSessionChurch(sessionId, body.churchId);
      via = 'twigga_cms_session';
    }
  } else {
    const auth = getAuth();
    const ba = await auth.api.getSession({ headers: request.headers });

    if (ba?.session?.token) {
      const updateResponse = await auth.api.updateSession({
        body: { activeChurchId: body.churchId },
        headers: request.headers,
        asResponse: true,
      });

      if (!updateResponse.ok) {
        const text = await updateResponse.text();
        throw validationFailed(
          [
            {
              field: 'churchId',
              code: 'session_update_failed',
              message: text.slice(0, 200),
            },
          ],
          'Failed to update active church on session',
        );
      }

      setCookieHeaders =
        typeof updateResponse.headers.getSetCookie === 'function'
          ? updateResponse.headers.getSetCookie()
          : [];
      via = 'session';
    } else if (!allowDevAuth) {
      throw unauthorized();
    }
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
