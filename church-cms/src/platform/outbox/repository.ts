import { and, eq, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { getEnv } from '@/platform/config/env';
import type { Db } from '@/platform/db/client';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { domainEventOutbox } from '@/modules/platform/db-schema';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const COLLECTION = 'domain_event_outbox';

export type DomainEventInput = {
  eventName: string;
  payload?: Record<string, unknown>;
  /** Platform-level events may omit church (rare). */
  churchId?: string | null;
};

export type DomainEventRow = {
  id: string;
  churchId: string | null;
  eventName: string;
  payload: Record<string, unknown>;
  status: string;
  createdAt: Date;
  publishedAt: Date | null;
};

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

function collectionFor(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

/** Append a domain event for companion apps (ADR-0005 / ecosystem outbox). */
export async function enqueueDomainEvent(
  db: Db,
  ctx: Ctx,
  input: DomainEventInput,
): Promise<string> {
  const id = newId();
  const churchId = input.churchId === undefined ? ctx.churchId : input.churchId;
  if (useTwiggaDocs()) {
    if (!churchId) {
      throw new Error('Twigga outbox requires a churchId');
    }
    const now = new Date().toISOString();
    await twiggaSetDocument(collectionFor(churchId), id, {
      id,
      churchId,
      eventName: input.eventName,
      payload: input.payload ?? {},
      status: 'pending',
      createdAt: now,
      publishedAt: null,
    });
    return id;
  }
  await db.insert(domainEventOutbox).values({
    id,
    churchId,
    eventName: input.eventName,
    payload: input.payload ?? {},
    status: 'pending',
  });
  return id;
}

export async function listPendingDomainEvents(
  db: Db,
  ctx: Ctx,
  limit = 50,
): Promise<DomainEventRow[]> {
  if (useTwiggaDocs()) {
    const rows = await twiggaQueryDocuments(collectionFor(ctx.churchId), {
      filters: [{ fieldPath: 'status', op: '==', value: 'pending' }],
      limit,
      orderBy: [{ fieldPath: 'createdAt', direction: 'ASCENDING' }],
    });
    return rows.map((row) => {
      assertTenantDoc(ctx, row.fields);
      return {
        id: String(row.fields.id ?? row.id),
        churchId:
          typeof row.fields.churchId === 'string' ? row.fields.churchId : null,
        eventName: String(row.fields.eventName ?? ''),
        payload:
          row.fields.payload && typeof row.fields.payload === 'object'
            ? (row.fields.payload as Record<string, unknown>)
            : {},
        status: String(row.fields.status ?? 'pending'),
        createdAt: new Date(String(row.fields.createdAt)),
        publishedAt: row.fields.publishedAt
          ? new Date(String(row.fields.publishedAt))
          : null,
      };
    });
  }
  const rows = await db
    .select()
    .from(domainEventOutbox)
    .where(
      and(
        eq(domainEventOutbox.churchId, ctx.churchId),
        eq(domainEventOutbox.status, 'pending'),
      ),
    )
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    churchId: r.churchId,
    eventName: r.eventName,
    payload: (r.payload as Record<string, unknown>) ?? {},
    status: r.status,
    createdAt: r.createdAt,
    publishedAt: r.publishedAt,
  }));
}

export async function markDomainEventPublished(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<void> {
  const now = new Date();
  if (useTwiggaDocs()) {
    const fields = await twiggaGetDocument(collectionFor(ctx.churchId), id);
    if (!fields) return;
    assertTenantDoc(ctx, fields);
    await twiggaSetDocument(collectionFor(ctx.churchId), id, {
      ...fields,
      status: 'published',
      publishedAt: now.toISOString(),
    });
    return;
  }
  await db
    .update(domainEventOutbox)
    .set({ status: 'published', publishedAt: now })
    .where(
      and(
        eq(domainEventOutbox.id, id),
        eq(domainEventOutbox.churchId, ctx.churchId),
        isNull(domainEventOutbox.publishedAt),
      ),
    );
}
