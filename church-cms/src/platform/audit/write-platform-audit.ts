import type { PlatformCtx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { setPlatformDoc } from '@/platform/twigga/platform-docs';

export interface PlatformAuditInput {
  action: string;
  entityType: string;
  entityId?: string;
  churchId?: string;
  outcome?: 'success' | 'failure' | 'denied';
  reason?: string;
  ipHash?: string;
  metadata?: Record<string, unknown>;
}

/** Append a platform audit event. Prefer same transaction as the mutation. */
export async function writePlatformAudit(
  db: Db,
  ctx: PlatformCtx,
  input: PlatformAuditInput,
): Promise<void> {
  
    const id = newId();
    await setPlatformDoc('platform/audit_events', id, {
      id,
      actorUserId: ctx.actor.userAccountId,
      action: input.action,
      outcome: input.outcome ?? 'success',
      churchId: input.churchId ?? ctx.churchId ?? null,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      requestId: ctx.requestId,
      ipHash: input.ipHash ?? null,
      reason: input.reason ?? null,
      metadata: input.metadata ?? {},
      createdAt: new Date().toISOString(),
    });
    return;
}
