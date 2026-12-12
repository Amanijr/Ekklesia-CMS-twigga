import { churchCollection } from '@/platform/db/tenant-docs';
import {
  listChurchIds,
  listPlatformDocs,
} from '@/platform/twigga/platform-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import { allJobs } from './integrations-repository-twigga';
import { countOpenFindingsTwigga } from './repository-twigga';

const AUDIT = 'platform/audit_events';
const WEBHOOKS = 'platform/webhook_events';
const PROVISION = 'platform/provisioning';
const SESSIONS = 'identity/sessions';

export async function countMessageJobsByStatusTwigga(since: Date) {
  const sinceIso = since.toISOString();
  const counts = new Map<string, number>();
  for (const job of await allJobs()) {
    if (job.deletedAt) continue;
    if (String(job.createdAt ?? '') < sinceIso) continue;
    const status = String(job.status ?? '');
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return [...counts.entries()].map(([status, n]) => ({ status, n }));
}

export async function listMessageJobsTwigga(query: {
  status?: string;
  channel?: string;
  limit: number;
  since?: Date;
}) {
  let jobs = (await allJobs()).filter((j) => !j.deletedAt);
  if (query.status) jobs = jobs.filter((j) => String(j.status) === query.status);
  if (query.channel) {
    jobs = jobs.filter((j) => String(j.channel) === query.channel);
  }
  if (query.since) {
    const sinceIso = query.since.toISOString();
    jobs = jobs.filter((j) => String(j.createdAt ?? '') >= sinceIso);
  }
  jobs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return jobs.slice(0, query.limit).map((j) => ({
    id: String(j.id),
    churchId: String(j.churchId),
    channel: String(j.channel),
    status: String(j.status),
    title: typeof j.title === 'string' ? j.title : null,
    body: typeof j.body === 'string' ? j.body : null,
    createdAt: new Date(String(j.createdAt)),
    startedAt: j.startedAt ? new Date(String(j.startedAt)) : null,
    completedAt: j.completedAt ? new Date(String(j.completedAt)) : null,
  }));
}

function allDeliveries(jobs: Array<Record<string, unknown>>) {
  const out: Array<Record<string, unknown>> = [];
  for (const job of jobs) {
    const deliveries = Array.isArray(job.deliveries) ? job.deliveries : [];
    for (const d of deliveries) {
      if (!d || typeof d !== 'object') continue;
      out.push(d as Record<string, unknown>);
    }
  }
  return out;
}

export async function countDeliveriesByStatusTwigga(since: Date) {
  const sinceIso = since.toISOString();
  const counts = new Map<string, number>();
  for (const d of allDeliveries(await allJobs())) {
    if (String(d.createdAt ?? '') < sinceIso) continue;
    const status = String(d.status ?? '');
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return [...counts.entries()].map(([status, n]) => ({ status, n }));
}

export async function listMessageDeliveriesTwigga(query: {
  status?: string;
  limit: number;
  since?: Date;
}) {
  let rows = allDeliveries(await allJobs());
  if (query.status) rows = rows.filter((d) => String(d.status) === query.status);
  if (query.since) {
    const sinceIso = query.since.toISOString();
    rows = rows.filter((d) => String(d.createdAt ?? '') >= sinceIso);
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, query.limit).map((d) => ({
    id: String(d.id),
    jobId: String(d.jobId),
    channel: String(d.channel),
    toAddress: String(d.toAddress ?? ''),
    status: String(d.status),
    providerRef: typeof d.providerRef === 'string' ? d.providerRef : null,
    error: typeof d.error === 'string' ? d.error : null,
    sentAt: d.sentAt ? new Date(String(d.sentAt)) : null,
    createdAt: new Date(String(d.createdAt)),
  }));
}

export async function countActiveSessionsTwigga() {
  const rows = await twiggaQueryDocuments(SESSIONS, { limit: 500 });
  const now = Date.now();
  return rows.filter((r) => Number(r.fields.expiresAtMs ?? 0) > now).length;
}

export async function countOpenFindingsMonitoringTwigga() {
  return countOpenFindingsTwigga();
}

export async function countFailedProvisioningSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (await listPlatformDocs(PROVISION, 500)).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.status) === 'failed' &&
      String(r.fields.updatedAt ?? '') >= sinceIso,
  ).length;
}

export async function countFailedWebhooksTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (await listPlatformDocs(WEBHOOKS, 500)).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.processingStatus) === 'failed' &&
      String(r.fields.receivedAt ?? '') >= sinceIso,
  ).length;
}

export async function countPlatformAuditsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (await listPlatformDocs(AUDIT, 500)).filter(
    (r) => String(r.fields.createdAt ?? '') >= sinceIso,
  ).length;
}

export async function findAuditsByRequestIdTwigga(requestId: string) {
  const rows = (await listPlatformDocs(AUDIT, 100, [
    { fieldPath: 'requestId', op: '==', value: requestId },
  ]))
    .filter((r) => String(r.fields.requestId) === requestId)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, 100).map((r) => ({
    id: String(r.fields.id ?? r.id),
    action: String(r.fields.action ?? ''),
    outcome: String(r.fields.outcome ?? 'success'),
    actorUserId:
      typeof r.fields.actorUserId === 'string' ? r.fields.actorUserId : null,
    churchId: typeof r.fields.churchId === 'string' ? r.fields.churchId : null,
    entityType: String(r.fields.entityType ?? ''),
    entityId: typeof r.fields.entityId === 'string' ? r.fields.entityId : null,
    requestId: typeof r.fields.requestId === 'string' ? r.fields.requestId : null,
    reason: typeof r.fields.reason === 'string' ? r.fields.reason : null,
    createdAt: new Date(String(r.fields.createdAt)),
  }));
}

export async function findWebhooksByCorrelationTwigga(correlationId: string) {
  const [direct, recent] = await Promise.all([
    listPlatformDocs(WEBHOOKS, 50, [
      { fieldPath: 'correlationId', op: '==', value: correlationId },
    ]),
    listPlatformDocs(WEBHOOKS, 500),
  ]);
  const unique = new Map([...recent, ...direct].map((row) => [row.id, row]));
  const rows = [...unique.values()]
    .filter((r) => {
      if (r.fields.deletedAt) return false;
      if (String(r.fields.correlationId) === correlationId) return true;
      const meta =
        r.fields.metadata && typeof r.fields.metadata === 'object'
          ? (r.fields.metadata as Record<string, unknown>)
          : {};
      return String(meta.requestId ?? '') === correlationId;
    })
    .sort((a, b) =>
      String(b.fields.receivedAt).localeCompare(String(a.fields.receivedAt)),
    );
  return rows.slice(0, 50).map((r) => ({
    id: String(r.fields.id ?? r.id),
    integrationCode: String(r.fields.integrationCode),
    eventType: String(r.fields.eventType),
    processingStatus: String(r.fields.processingStatus),
    correlationId:
      typeof r.fields.correlationId === 'string' ? r.fields.correlationId : null,
    churchId: typeof r.fields.churchId === 'string' ? r.fields.churchId : null,
    receivedAt: new Date(String(r.fields.receivedAt)),
    errorMessage:
      typeof r.fields.errorMessage === 'string' ? r.fields.errorMessage : null,
  }));
}

export async function listRecentFailuresTwigga(since: Date, limit: number) {
  const sinceIso = since.toISOString();
  const jobs = (await allJobs())
    .filter(
      (j) =>
        !j.deletedAt &&
        String(j.status) === 'failed' &&
        String(j.createdAt ?? '') >= sinceIso,
    )
    .map((j) => ({
      id: String(j.id),
      kind: 'message_job',
      status: String(j.status),
      detail: String(j.channel ?? ''),
      churchId: String(j.churchId),
      at: new Date(String(j.createdAt)),
    }));
  const webhooks = (await listPlatformDocs(WEBHOOKS, 500))
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.processingStatus) === 'failed' &&
        String(r.fields.receivedAt ?? '') >= sinceIso,
    )
    .map((r) => ({
      id: String(r.fields.id ?? r.id),
      kind: 'webhook',
      status: String(r.fields.processingStatus),
      detail: String(r.fields.eventType ?? ''),
      churchId:
        typeof r.fields.churchId === 'string' ? r.fields.churchId : null,
      at: new Date(String(r.fields.receivedAt)),
    }));
  const provision = (await listPlatformDocs(PROVISION, 500))
    .filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.status) === 'failed' &&
        String(r.fields.updatedAt ?? '') >= sinceIso,
    )
    .map((r) => ({
      id: String(r.fields.id ?? r.id),
      kind: 'provisioning',
      status: String(r.fields.status),
      detail:
        typeof r.fields.errorMessage === 'string'
          ? r.fields.errorMessage
          : null,
      churchId: typeof r.fields.churchId === 'string' ? r.fields.churchId : null,
      at: new Date(String(r.fields.updatedAt)),
    }));
  return [...jobs, ...webhooks, ...provision]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, limit);
}

export async function probeDatabaseTwigga() {
  const started = Date.now();
  try {
    const ids = await listChurchIds();
    let churches = 0;
    for (const churchId of ids) {
      const rows = await twiggaQueryDocuments(
        churchCollection(churchId, 'church_profile'),
        { limit: 5 },
      );
      if (rows.some((r) => !r.fields.deletedAt)) churches += 1;
    }
    return { ok: true, latencyMs: Date.now() - started, churches };
  } catch {
    return { ok: false, latencyMs: Date.now() - started, churches: 0 };
  }
}
