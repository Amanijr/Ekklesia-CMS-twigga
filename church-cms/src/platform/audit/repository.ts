import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { getEnv } from '@/platform/config/env';
import type { Db } from '@/platform/db/client';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { auditEvents } from '@/modules/platform/db-schema';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import type { ListAuditEventsQuery } from './schemas';

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

export async function listAuditEvents(
  db: Db,
  ctx: Ctx,
  query: ListAuditEventsQuery,
) {
  if (useTwiggaDocs()) {
    const filters: Array<{
      fieldPath: string;
      op: '==';
      value: string;
    }> = [];
    if (query.action) {
      filters.push({ fieldPath: 'action', op: '==', value: query.action });
    }
    if (query.entityType) {
      filters.push({
        fieldPath: 'entityType',
        op: '==',
        value: query.entityType,
      });
    }
    if (query.entityId) {
      filters.push({ fieldPath: 'entityId', op: '==', value: query.entityId });
    }
    if (query.actorUserId) {
      filters.push({
        fieldPath: 'actorUserId',
        op: '==',
        value: query.actorUserId,
      });
    }
    const rows = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'audit_events'),
      {
        filters,
        limit: Math.min(query.limit * 3, 200),
        orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
      },
    );
    let mapped = rows.map((row) => {
      assertTenantDoc(ctx, row.fields);
      return {
        id: String(row.fields.id ?? row.id),
        actorUserId:
          typeof row.fields.actorUserId === 'string'
            ? row.fields.actorUserId
            : null,
        action: String(row.fields.action ?? ''),
        entityType: String(row.fields.entityType ?? ''),
        entityId:
          typeof row.fields.entityId === 'string' ? row.fields.entityId : null,
        metadata: (row.fields.metadata as Record<string, unknown>) ?? {},
        createdAt: new Date(String(row.fields.createdAt)),
      };
    });
    if (query.from) {
      const fromMs = Date.parse(query.from);
      mapped = mapped.filter((r) => r.createdAt.getTime() >= fromMs);
    }
    if (query.to) {
      const toMs = Date.parse(query.to);
      mapped = mapped.filter((r) => r.createdAt.getTime() <= toMs);
    }
    return mapped.slice(0, query.limit);
  }

  const conditions = [eq(auditEvents.churchId, ctx.churchId)];
  if (query.from) conditions.push(gte(auditEvents.createdAt, new Date(query.from)));
  if (query.to) conditions.push(lte(auditEvents.createdAt, new Date(query.to)));
  if (query.action) conditions.push(eq(auditEvents.action, query.action));
  if (query.entityType) conditions.push(eq(auditEvents.entityType, query.entityType));
  if (query.entityId) conditions.push(eq(auditEvents.entityId, query.entityId));
  if (query.actorUserId) {
    conditions.push(eq(auditEvents.actorUserId, query.actorUserId));
  }

  return db
    .select({
      id: auditEvents.id,
      actorUserId: auditEvents.actorUserId,
      action: auditEvents.action,
      entityType: auditEvents.entityType,
      entityId: auditEvents.entityId,
      metadata: auditEvents.metadata,
      createdAt: auditEvents.createdAt,
    })
    .from(auditEvents)
    .where(and(...conditions))
    .orderBy(desc(auditEvents.createdAt))
    .limit(query.limit);
}

export async function countAuditEvents(db: Db, ctx: Ctx) {
  if (useTwiggaDocs()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'audit_events'),
      { limit: 500 },
    );
    for (const row of rows) assertTenantDoc(ctx, row.fields);
    return rows.length;
  }
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(auditEvents)
    .where(eq(auditEvents.churchId, ctx.churchId));
  return Number(row?.count ?? 0);
}
