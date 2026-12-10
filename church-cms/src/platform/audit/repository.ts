import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import type { ListAuditEventsQuery } from './schemas';

export async function listAuditEvents(
  db: Db,
  ctx: Ctx,
  query: ListAuditEventsQuery,
) {
  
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

export async function countAuditEvents(db: Db, ctx: Ctx) {
  
    const rows = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'audit_events'),
      { limit: 500 },
    );
    for (const row of rows) assertTenantDoc(ctx, row.fields);
    return rows.length;
}
