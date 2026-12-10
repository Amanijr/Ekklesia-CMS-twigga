import { getEnv } from '@/platform/config/env';
import { getAuth } from './better-auth';
import {
  clearTwiggaCmsSessionCookie,
  readTwiggaCmsSessionId,
  loadTwiggaCmsSession,
  type TwiggaCmsSession,
} from './twigga-cms-session';

/** Raw identity from the active auth session backend (before CMS RBAC). */
export type RawAuthSession = {
  userAccountId: string;
  activeChurchId: string | null;
  twoFactorEnabled: boolean;
};

/**
 * Session read port. Better Auth cookies today; Twigga CMS session docs when
 * AUTH_PROVIDER=twigga.
 */
export interface SessionBackend {
  getRawSession(request: Request): Promise<RawAuthSession | null>;
}

class BetterAuthSessionBackend implements SessionBackend {
  async getRawSession(request: Request): Promise<RawAuthSession | null> {
    const auth = getAuth();
    const ba = await auth.api.getSession({ headers: request.headers });
    if (!ba?.user?.id || !ba.session) return null;
    return {
      userAccountId: ba.user.id,
      activeChurchId:
        (ba.session as { activeChurchId?: string | null }).activeChurchId ??
        null,
      twoFactorEnabled: Boolean(
        (ba.user as { twoFactorEnabled?: boolean }).twoFactorEnabled,
      ),
    };
  }
}

class TwiggaCmsSessionBackend implements SessionBackend {
  async getRawSession(request: Request): Promise<RawAuthSession | null> {
    const sessionId = readTwiggaCmsSessionId(request);
    if (!sessionId) return null;
    const session = await loadTwiggaCmsSession(sessionId);
    if (!session) return null;
    if (session.expiresAtMs <= Date.now()) {
      await clearTwiggaCmsSessionCookie();
      return null;
    }
    // Mirror Better Auth: no full session until MFA completes for 2FA users.
    if (session.twoFactorEnabled && !session.mfaCompleted) {
      return null;
    }
    return toRaw(session);
  }
}

function toRaw(session: TwiggaCmsSession): RawAuthSession {
  return {
    userAccountId: session.userAccountId,
    activeChurchId: session.activeChurchId,
    twoFactorEnabled: session.twoFactorEnabled,
  };
}

let override: SessionBackend | null = null;

/** Resolve session backend from AUTH_PROVIDER (or test override). */
export function getSessionBackend(): SessionBackend {
  if (override) return override;
  const provider = getEnv().AUTH_PROVIDER;
  if (provider === 'twigga') return new TwiggaCmsSessionBackend();
  return new BetterAuthSessionBackend();
}

/** Test helper. */
export function setSessionBackendForTests(
  backend: SessionBackend | null,
): void {
  override = backend;
}
