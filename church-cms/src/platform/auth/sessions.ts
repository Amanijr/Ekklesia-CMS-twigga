import type { Ctx } from '@/platform/auth/ctx';
import { writeAudit } from '@/platform/audit';
import { getDb } from '@/platform/db/client';
import { forbidden, notFound } from '@/platform/errors';
import { readTwiggaCmsSessionId } from './twigga-cms-session';
import {
  deleteOtherSessionsTwigga,
  deleteSessionTwigga,
  getSessionOwnerTwigga,
  listSessionsForUserTwigga,
} from './credentials-twigga';

export type MemberSessionView = {
  id: string;
  current: boolean;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  activeChurchId: string | null;
};

async function currentSessionId(request: Request): Promise<string | null> {
  return readTwiggaCmsSessionId(request);
}

/** List the authenticated user's non-expired sessions. */
export async function listMySessions(
  ctx: Ctx,
  request: Request,
): Promise<{ data: MemberSessionView[] }> {
  const currentId = await currentSessionId(request);
  const rows = await listSessionsForUserTwigga(ctx.actor.userAccountId);
  return {
    data: rows.map((r) => ({
      id: r.id,
      current: currentId != null && r.id === currentId,
      createdAt: new Date(r.createdAt).toISOString(),
      expiresAt: new Date(r.expiresAtMs).toISOString(),
      ipAddress: null,
      userAgent: null,
      activeChurchId: r.activeChurchId,
    })),
  };
}

/**
 * Revoke one of the caller's sessions. Revoking the current session signs them out.
 * Returns `{ signedOut: true }` when the current session was removed.
 */
export async function revokeMySession(
  ctx: Ctx,
  request: Request,
  sessionId: string,
): Promise<{ revoked: true; signedOut: boolean }> {
  const db = getDb();
  const currentId = await currentSessionId(request);
  const row = await getSessionOwnerTwigga(sessionId);
  if (!row) throw notFound();
  if (row.userAccountId !== ctx.actor.userAccountId) throw forbidden();
  await deleteSessionTwigga(sessionId);
  await writeAudit(db, ctx, {
    action: 'auth.session.revoked',
    entityType: 'session',
    entityId: sessionId,
    metadata: { self: true, wasCurrent: currentId === sessionId },
  });
  return { revoked: true as const, signedOut: currentId === sessionId };
}

/** Revoke every session except the current one. */
export async function revokeOtherSessions(
  ctx: Ctx,
  request: Request,
): Promise<{ revokedCount: number }> {
  const db = getDb();
  const currentId = await currentSessionId(request);
  const revokedCount = await deleteOtherSessionsTwigga(
    ctx.actor.userAccountId,
    currentId,
  );
  await writeAudit(db, ctx, {
    action: 'auth.session.revoked_others',
    entityType: 'user_account',
    entityId: ctx.actor.userAccountId,
    metadata: { revokedCount },
  });
  return { revokedCount };
}
