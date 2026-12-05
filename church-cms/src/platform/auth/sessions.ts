import { and, desc, eq, gt, ne, sql } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth/ctx';
import { writeAudit } from '@/platform/audit';
import { getDb } from '@/platform/db/client';
import { forbidden, notFound } from '@/platform/errors';
import { getAuth } from './better-auth';
import { session as authSession } from './db-schema';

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
  const auth = getAuth();
  const ba = await auth.api.getSession({ headers: request.headers });
  return ba?.session?.id ?? null;
}

/** List the authenticated user's non-expired Better Auth sessions. */
export async function listMySessions(
  ctx: Ctx,
  request: Request,
): Promise<{ data: MemberSessionView[] }> {
  const db = getDb();
  const currentId = await currentSessionId(request);
  const rows = await db
    .select({
      id: authSession.id,
      createdAt: authSession.createdAt,
      expiresAt: authSession.expiresAt,
      ipAddress: authSession.ipAddress,
      userAgent: authSession.userAgent,
      activeChurchId: authSession.activeChurchId,
    })
    .from(authSession)
    .where(
      and(
        eq(authSession.userId, ctx.actor.userAccountId),
        gt(authSession.expiresAt, sql`now()`),
      ),
    )
    .orderBy(desc(authSession.createdAt))
    .limit(50);

  return {
    data: rows.map((r) => ({
      id: r.id,
      current: currentId != null && r.id === currentId,
      createdAt: r.createdAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      ipAddress: r.ipAddress ?? null,
      userAgent: r.userAgent ?? null,
      activeChurchId: r.activeChurchId ?? null,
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

  const [row] = await db
    .select({ id: authSession.id, userId: authSession.userId })
    .from(authSession)
    .where(eq(authSession.id, sessionId))
    .limit(1);

  if (!row) throw notFound();
  if (row.userId !== ctx.actor.userAccountId) throw forbidden();

  await db.delete(authSession).where(eq(authSession.id, sessionId));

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
  if (!currentId) {
    // No cookie session — revoke everything for this user.
    const deleted = await db
      .delete(authSession)
      .where(eq(authSession.userId, ctx.actor.userAccountId))
      .returning();
    await writeAudit(db, ctx, {
      action: 'auth.session.revoked_others',
      entityType: 'user_account',
      entityId: ctx.actor.userAccountId,
      metadata: { revokedCount: deleted.length },
    });
    return { revokedCount: deleted.length };
  }

  const deleted = await db
    .delete(authSession)
    .where(
      and(
        eq(authSession.userId, ctx.actor.userAccountId),
        ne(authSession.id, currentId),
      ),
    )
    .returning();

  await writeAudit(db, ctx, {
    action: 'auth.session.revoked_others',
    entityType: 'user_account',
    entityId: ctx.actor.userAccountId,
    metadata: { revokedCount: deleted.length },
  });

  return { revokedCount: deleted.length };
}
