import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { twiggaSetDocument } from '@/platform/twigga/document';

export interface AuditInput {
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

/** Append an audit event. Prefer calling inside the same transaction as the mutation. */
export async function writeAudit(db: Db, ctx: Ctx, input: AuditInput): Promise<void> {
  const id = newId();
  
    await twiggaSetDocument(
      churchCollection(ctx.churchId, 'audit_events'),
      id,
      {
        id,
        churchId: ctx.churchId,
        actorUserId: ctx.actor.userAccountId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        metadata: input.metadata ?? {},
        createdAt: new Date().toISOString(),
      },
    );
    return;
}
