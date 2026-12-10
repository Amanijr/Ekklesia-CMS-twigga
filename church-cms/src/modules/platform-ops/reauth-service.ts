import type { PlatformCtx } from '@/platform/auth/ctx';
import { writePlatformAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { getDb } from '@/platform/db/client';
import { forbidden } from '@/platform/errors';
import type { ReauthBody } from './schemas';

const WINDOW_MINUTES = 15;
const MAX_FAILURES = 5;

/**
 * Confirm the signed-in operator's PIN before destructive platform mutations.
 * Failures are audited; five failures in fifteen minutes lock further attempts.
 */
export async function confirmOperatorPin(ctx: PlatformCtx, body: ReauthBody) {
  const db = getDb();
  const userId = ctx.actor.userAccountId;
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000);

  let failCount = 0;
  const { listPlatformDocs } = await import('@/platform/twigga/platform-docs');
    const rows = await listPlatformDocs('platform/audit_events', 500);
    failCount = rows.filter((r) => {
      if (String(r.fields.actorUserId ?? '') !== userId) return false;
      if (String(r.fields.action ?? '') !== 'platform.reauth_failed') return false;
      const created = new Date(String(r.fields.createdAt ?? 0));
      return created.getTime() >= since.getTime();
    }).length;

  if (failCount >= MAX_FAILURES) {
    throw forbidden(
      `Too many failed PIN confirmations. Wait ${WINDOW_MINUTES} minutes and try again.`,
    );
  }

  const { getCredentialTwigga } = await import(
      '@/platform/auth/credentials-twigga'
    );
  const hash = (await getCredentialTwigga(userId))?.passwordHash;
  const ok =
    Boolean(hash) &&
    (await (
      await import('@/platform/auth/pin-hash')
    ).verifyPinTwigga(hash!, body.pin));

  if (!ok) {
    await writePlatformAudit(db, ctx, {
      action: 'platform.reauth_failed',
      entityType: 'platform_operator',
      entityId: userId,
      outcome: 'denied',
      metadata: sanitizeAuditMetadata({ windowMinutes: WINDOW_MINUTES }),
    });
    throw forbidden('PIN confirmation failed.');
  }

  await writePlatformAudit(db, ctx, {
    action: 'platform.reauth_ok',
    entityType: 'platform_operator',
    entityId: userId,
    metadata: {},
  });

  return { confirmed: true as const };
}
