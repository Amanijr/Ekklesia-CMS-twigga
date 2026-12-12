import { newId } from '@/platform/db/ids';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  getPlatformDoc,
  isoPatch,
  listChurchIds,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import type { IntegrationCatalogueEntry } from './integrations-catalogue';

const INTEGRATIONS = 'platform/integrations';
const WEBHOOKS = 'platform/webhook_events';
const ATTEMPTS = 'platform/webhook_attempts';

function row(fields: Record<string, unknown>, id: string) {
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function listIntegrationRowsTwigga() {
  const rows = (await listPlatformDocs(INTEGRATIONS, 200))
    .filter((r) => !r.fields.deletedAt)
    .sort((a, b) => String(a.fields.code).localeCompare(String(b.fields.code)));
  return rows.map((r) => row(r.fields, r.id));
}

export async function upsertIntegrationFromCatalogueTwigga(
  entry: IntegrationCatalogueEntry,
  configSummary: Record<string, unknown>,
) {
  const rows = await listPlatformDocs(INTEGRATIONS, 200);
  const existing = rows.find(
    (r) => !r.fields.deletedAt && String(r.fields.code) === entry.code,
  );
  const now = new Date().toISOString();
  if (existing) {
    const id = String(existing.fields.id ?? existing.id);
    await setPlatformDoc(INTEGRATIONS, id, {
      ...existing.fields,
      name: entry.name,
      category: entry.category,
      scope: entry.scope,
      description: entry.description,
      configSummary,
      updatedAt: now,
    });
    return id;
  }
  const id = newId();
  await setPlatformDoc(INTEGRATIONS, id, {
    id,
    code: entry.code,
    name: entry.name,
    category: entry.category,
    scope: entry.scope,
    description: entry.description,
    configSummary,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
  return id;
}

export async function findWebhookByIdempotencyKeyTwigga(key: string) {
  const rows = await listPlatformDocs(WEBHOOKS, 500);
  const match = rows.find(
    (r) => !r.fields.deletedAt && String(r.fields.idempotencyKey) === key,
  );
  return match ? row(match.fields, match.id) : null;
}

export async function findWebhookByIdTwigga(id: string) {
  const fields = await getPlatformDoc(WEBHOOKS, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function insertWebhookEventTwigga(input: {
  id: string;
  integrationCode: string;
  direction: string;
  eventType: string;
  churchId?: string | null;
  correlationId?: string | null;
  idempotencyKey?: string | null;
  payloadRedacted: Record<string, unknown>;
  httpStatus?: number | null;
  processingStatus: string;
  errorMessage?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown>;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(WEBHOOKS, input.id, {
    id: input.id,
    integrationCode: input.integrationCode,
    direction: input.direction,
    eventType: input.eventType,
    churchId: input.churchId ?? null,
    correlationId: input.correlationId ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    payloadRedacted: input.payloadRedacted,
    httpStatus: input.httpStatus ?? null,
    processingStatus: input.processingStatus,
    receivedAt: now,
    processedAt:
      input.processingStatus === 'succeeded' ||
      input.processingStatus === 'failed'
        ? now
        : null,
    errorMessage: input.errorMessage ?? null,
    durationMs: input.durationMs ?? null,
    retryCount: 0,
    metadata: input.metadata ?? {},
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function updateWebhookEventTwigga(
  id: string,
  patch: Record<string, unknown>,
) {
  const current = await getPlatformDoc(WEBHOOKS, id);
  if (!current) return;
  await setPlatformDoc(WEBHOOKS, id, {
    ...current,
    ...isoPatch(patch),
    updatedAt: new Date().toISOString(),
  });
}

export async function insertWebhookAttemptTwigga(input: {
  eventId: string;
  attemptNumber: number;
  outcome: string;
  httpStatus?: number | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const id = newId();
  await setPlatformDoc(ATTEMPTS, id, {
    id,
    eventId: input.eventId,
    attemptNumber: input.attemptNumber,
    outcome: input.outcome,
    httpStatus: input.httpStatus ?? null,
    durationMs: input.durationMs ?? null,
    errorMessage: input.errorMessage ?? null,
    metadata: input.metadata ?? {},
    createdAt: new Date().toISOString(),
  });
}

export async function listWebhookEventsTwigga(query: {
  integrationCode?: string;
  direction?: string;
  status?: string;
  limit: number;
}) {
  const filters = query.integrationCode
    ? [{ fieldPath: 'integrationCode', op: '==' as const, value: query.integrationCode }]
    : undefined;
  let rows = (await listPlatformDocs(WEBHOOKS, 500, filters)).filter(
    (r) => !r.fields.deletedAt &&
      (!query.integrationCode || r.fields.integrationCode === query.integrationCode),
  );
  if (query.direction) {
    rows = rows.filter((r) => String(r.fields.direction) === query.direction);
  }
  if (query.status) {
    rows = rows.filter(
      (r) => String(r.fields.processingStatus) === query.status,
    );
  }
  rows.sort((a, b) =>
    String(b.fields.receivedAt).localeCompare(String(a.fields.receivedAt)),
  );
  return rows.slice(0, query.limit).map((r) => row(r.fields, r.id));
}

export async function listWebhookAttemptsTwigga(eventId: string) {
  const rows = (await listPlatformDocs(ATTEMPTS, 500, [
    { fieldPath: 'eventId', op: '==', value: eventId },
  ]))
    .filter((r) => String(r.fields.eventId) === eventId)
    .sort(
      (a, b) =>
        Number(a.fields.attemptNumber ?? 0) - Number(b.fields.attemptNumber ?? 0),
    );
  return rows.map((r) => row(r.fields, r.id));
}

export async function countWebhookOutcomesSinceTwigga(
  integrationCode: string,
  since: Date,
) {
  const sinceIso = since.toISOString();
  const rows = (await listPlatformDocs(WEBHOOKS, 500)).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.integrationCode) === integrationCode &&
      String(r.fields.receivedAt ?? '') >= sinceIso,
  );
  let succeeded = 0;
  let failed = 0;
  for (const r of rows) {
    const status = String(r.fields.processingStatus);
    if (status === 'succeeded' || status === 'replayed') succeeded += 1;
    if (status === 'failed') failed += 1;
  }
  return { succeeded, failed, total: rows.length };
}

async function allJobs() {
  const out: Array<Record<string, unknown>> = [];
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'message_jobs'),
      { limit: 500 },
    );
    for (const r of rows) {
      out.push({ ...r.fields, id: String(r.fields.id ?? r.id), churchId });
    }
  }
  return out;
}

export async function countMessageDeliveryOutcomesSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let total = 0;
  for (const job of await allJobs()) {
    const deliveries = Array.isArray(job.deliveries) ? job.deliveries : [];
    for (const d of deliveries) {
      if (!d || typeof d !== 'object') continue;
      const del = d as Record<string, unknown>;
      if (String(del.createdAt ?? '') < sinceIso) continue;
      total += 1;
      if (del.status === 'sent') sent += 1;
      if (del.status === 'delivered') delivered += 1;
      if (del.status === 'failed') failed += 1;
    }
  }
  return { sent, delivered, failed, total };
}

export async function recentFailedJobsTwigga(since: Date, limit: number) {
  const sinceIso = since.toISOString();
  const jobs = (await allJobs())
    .filter(
      (j) =>
        !j.deletedAt &&
        String(j.status) === 'failed' &&
        String(j.createdAt ?? '') >= sinceIso,
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return jobs.slice(0, limit).map((j) => ({
    id: String(j.id),
    churchId: String(j.churchId),
    channel: String(j.channel),
    status: String(j.status),
    completedAt: j.completedAt ? new Date(String(j.completedAt)) : null,
  }));
}

export async function nextAttemptNumberTwigga(eventId: string) {
  const rows = (await listPlatformDocs(ATTEMPTS, 500)).filter(
    (r) => String(r.fields.eventId) === eventId,
  );
  const max = rows.reduce(
    (n, r) => Math.max(n, Number(r.fields.attemptNumber ?? 0)),
    0,
  );
  return max + 1;
}

export { allJobs };
