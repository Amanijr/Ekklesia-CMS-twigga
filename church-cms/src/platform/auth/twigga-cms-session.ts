import { createHash, randomBytes } from 'node:crypto';
import { newId } from '@/platform/db/ids';
import {
  twiggaDeleteDocument,
  twiggaGetDocument,
  twiggaSetDocument,
} from '@/platform/twigga/document';

export const TWIGGA_CMS_SESSION_COOKIE = 'ekklesia.twigga_session';

const SESSION_COLLECTION = 'identity/sessions';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type TwiggaCmsSession = {
  id: string;
  userAccountId: string;
  activeChurchId: string | null;
  twoFactorEnabled: boolean;
  mfaCompleted: boolean;
  expiresAtMs: number;
  createdAt: string;
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Create a CMS session document and return the raw cookie token. */
export async function createTwiggaCmsSession(input: {
  userAccountId: string;
  activeChurchId: string | null;
  twoFactorEnabled: boolean;
  mfaCompleted: boolean;
  ttlMs?: number;
}): Promise<{ token: string; session: TwiggaCmsSession }> {
  const token = randomBytes(32).toString('base64url');
  const id = hashToken(token);
  const now = Date.now();
  const session: TwiggaCmsSession = {
    id,
    userAccountId: input.userAccountId,
    activeChurchId: input.activeChurchId,
    twoFactorEnabled: input.twoFactorEnabled,
    mfaCompleted: input.mfaCompleted,
    expiresAtMs: now + (input.ttlMs ?? DEFAULT_TTL_MS),
    createdAt: new Date(now).toISOString(),
  };
  await twiggaSetDocument(SESSION_COLLECTION, id, { ...session });
  return { token, session };
}

/** Load session by hashed id. */
export async function loadTwiggaCmsSession(
  sessionId: string,
): Promise<TwiggaCmsSession | null> {
  const fields = await twiggaGetDocument(SESSION_COLLECTION, sessionId);
  if (!fields) return null;
  const userAccountId = fields.userAccountId;
  if (typeof userAccountId !== 'string' || userAccountId.length === 0) {
    return null;
  }
  return {
    id: typeof fields.id === 'string' ? fields.id : sessionId,
    userAccountId,
    activeChurchId:
      typeof fields.activeChurchId === 'string'
        ? fields.activeChurchId
        : fields.activeChurchId === null
          ? null
          : null,
    twoFactorEnabled: Boolean(fields.twoFactorEnabled),
    mfaCompleted: Boolean(fields.mfaCompleted),
    expiresAtMs:
      typeof fields.expiresAtMs === 'number'
        ? fields.expiresAtMs
        : Date.now() - 1,
    createdAt:
      typeof fields.createdAt === 'string'
        ? fields.createdAt
        : new Date().toISOString(),
  };
}

/** Update activeChurchId on an existing session doc. */
export async function updateTwiggaCmsSessionChurch(
  sessionId: string,
  activeChurchId: string,
): Promise<void> {
  const existing = await loadTwiggaCmsSession(sessionId);
  if (!existing) return;
  await twiggaSetDocument(SESSION_COLLECTION, sessionId, {
    ...existing,
    activeChurchId,
  });
}

/** Delete session document. */
export async function deleteTwiggaCmsSession(
  sessionId: string,
): Promise<void> {
  await twiggaDeleteDocument(SESSION_COLLECTION, sessionId);
}

/** Read session cookie value and hash to document id. */
export function readTwiggaCmsSessionId(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === TWIGGA_CMS_SESSION_COOKIE) {
      const token = decodeURIComponent(rest.join('='));
      if (!token) return null;
      return hashToken(token);
    }
  }
  return null;
}

function sessionCookieAttributes(maxAgeSeconds: number): string {
  const parts = [
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  const domain = process.env.AUTH_COOKIE_DOMAIN?.trim();
  if (
    domain &&
    domain.startsWith('.') &&
    domain.length > 2 &&
    !domain.includes('localhost')
  ) {
    parts.push(`Domain=${domain}`);
  }
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.AUTH_COOKIE_SECURE === '1'
  ) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/** Build Set-Cookie for a new CMS session token. */
export function twiggaCmsSessionSetCookieHeader(token: string): string {
  return `${TWIGGA_CMS_SESSION_COOKIE}=${encodeURIComponent(token)}; ${sessionCookieAttributes(Math.floor(DEFAULT_TTL_MS / 1000))}`;
}

/** Clear cookie header (must match Domain/Path/Secure of the set cookie). */
export function twiggaCmsSessionClearCookieHeader(): string {
  return `${TWIGGA_CMS_SESSION_COOKIE}=; ${sessionCookieAttributes(0)}`;
}

/**
 * Placeholder for Next cookie mutation from non-route modules.
 * Route handlers should append Set-Cookie from login/logout responses.
 */
export async function clearTwiggaCmsSessionCookie(): Promise<void> {
  // Session invalidation is document delete; cookie clear is response-side.
}

/** Fresh opaque id helper for MFA challenge docs. */
export function newMfaChallengeId(): string {
  return newId();
}
