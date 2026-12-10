import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  deletePlatformDoc,
  getPlatformDoc,
  isoPatch,
  listChurchIds,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';
import { twiggaGetDocument, twiggaQueryDocuments, twiggaSetDocument } from '@/platform/twigga/document';
import { DEFAULT_CHURCH_ROLES } from './role-bootstrap';
import { DEFAULT_PLATFORM_PERMISSIONS } from './constants';
import type { ListFindingsQuery, ListPlatformAuditQuery } from './schemas';

const AUDIT = 'platform/audit_events';
const FINDINGS = 'platform/security_findings';
const OPERATORS = 'platform/operators';
const METRICS = 'platform/metric_snapshots';
const CHURCH_INDEX = 'church_index';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

async function churchProfiles() {
  const ids = await listChurchIds();
  const out: Record<string, unknown>[] = [];
  for (const churchId of ids) {
    const fields = await twiggaGetDocument(
      churchCollection(churchId, 'church_profile'),
      'self',
    );
    if (!fields || fields.deletedAt) continue;
    out.push({ ...fields, id: churchId, churchId });
  }
  return out;
}

async function countCollection(churchId: string, collection: string, pred?: (f: Record<string, unknown>) => boolean) {
  const rows = await twiggaQueryDocuments(churchCollection(churchId, collection), {
    limit: 500,
  });
  return rows.filter((r) => !r.fields.deletedAt && (!pred || pred(r.fields))).length;
}

export async function countChurchesTwigga() {
  return (await churchProfiles()).length;
}

export async function countPeopleTwigga() {
  let n = 0;
  for (const churchId of await listChurchIds()) {
    n += await countCollection(churchId, 'people');
  }
  return n;
}

export async function countActiveMembershipsTwigga() {
  let n = 0;
  for (const churchId of await listChurchIds()) {
    n += await countCollection(
      churchId,
      'memberships',
      (f) => String(f.status) === 'active',
    );
  }
  return n;
}

export async function countAttendanceCheckinsSinceTwigga(since: Date) {
  let n = 0;
  const sinceIso = since.toISOString();
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'attendance_sessions'),
      { limit: 500 },
    );
    for (const row of rows) {
      if (row.fields.deletedAt) continue;
      const records = Array.isArray(row.fields.records) ? row.fields.records : [];
      for (const rec of records) {
        if (!rec || typeof rec !== 'object') continue;
        const r = rec as Record<string, unknown>;
        if (r.deletedAt) continue;
        if (String(r.createdAt ?? '') >= sinceIso) n += 1;
      }
    }
  }
  return n;
}

export async function countMessageDeliveriesSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  let n = 0;
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'message_jobs'),
      { limit: 500 },
    );
    for (const row of rows) {
      const deliveries = Array.isArray(row.fields.deliveries)
        ? row.fields.deliveries
        : [];
      for (const d of deliveries) {
        if (!d || typeof d !== 'object') continue;
        const del = d as Record<string, unknown>;
        if (String(del.createdAt ?? '') >= sinceIso) n += 1;
      }
    }
  }
  return n;
}

export async function countOpenFindingsTwigga() {
  const rows = await listPlatformDocs(FINDINGS, 500);
  const open = rows.filter((r) => String(r.fields.status) === 'open');
  return {
    open: open.length,
    critical: open.filter((r) => String(r.fields.severity) === 'critical').length,
  };
}

export async function countFailedMessageJobsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  let n = 0;
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'message_jobs'),
      { limit: 500 },
    );
    n += rows.filter(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.status) === 'failed' &&
        String(r.fields.createdAt ?? '') >= sinceIso,
    ).length;
  }
  return n;
}

async function listTenantAudits() {
  const out: Record<string, unknown>[] = [];
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'audit_events'),
      { limit: 500 },
    );
    for (const row of rows) out.push({ ...row.fields, id: String(row.fields.id ?? row.id) });
  }
  return out;
}

export async function countAuthFailureAuditsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  const platform = (await listPlatformDocs(AUDIT, 500)).filter(
    (r) =>
      String(r.fields.outcome) === 'failure' &&
      String(r.fields.createdAt ?? '') >= sinceIso &&
      String(r.fields.action ?? '').startsWith('auth.'),
  );
  const church = (await listTenantAudits()).filter(
    (r) =>
      String(r.createdAt ?? '') >= sinceIso &&
      String(r.action ?? '').startsWith('auth.') &&
      String(r.action ?? '').includes('fail'),
  );
  return platform.length + church.length;
}

export async function listChurchesTwigga(
  query: { q?: string; lifecycleStatus?: string; limit?: number } = {},
) {
  let rows = await churchProfiles();
  if (query.lifecycleStatus) {
    rows = rows.filter((r) => String(r.lifecycleStatus) === query.lifecycleStatus);
  }
  if (query.q?.trim()) {
    const needle = query.q.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        String(r.name ?? '').toLowerCase().includes(needle) ||
        String(r.slug ?? '').toLowerCase().includes(needle),
    );
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, query.limit ?? 100).map((r) => ({
    id: String(r.id),
    name: String(r.name ?? ''),
    slug: String(r.slug ?? ''),
    timezone: String(r.timezone ?? 'Africa/Dar_es_Salaam'),
    defaultLocale: String(r.defaultLocale ?? 'sw'),
    lifecycleStatus: String(r.lifecycleStatus ?? 'active'),
    createdAt: new Date(String(r.createdAt)),
  }));
}

export async function getChurchByIdTwigga(churchId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(churchId, 'church_profile'),
    'self',
  );
  if (!fields || fields.deletedAt) return null;
  return {
    id: churchId,
    name: String(fields.name ?? ''),
    slug: String(fields.slug ?? ''),
    timezone: String(fields.timezone ?? 'Africa/Dar_es_Salaam'),
    defaultLocale: String(fields.defaultLocale ?? 'sw'),
    lifecycleStatus: String(fields.lifecycleStatus ?? 'active'),
    createdAt: new Date(String(fields.createdAt)),
  };
}

export async function churchCountsTwigga(churchId: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'memberships'),
    { limit: 500 },
  );
  const live = rows.filter((r) => !r.fields.deletedAt);
  return {
    memberships: live.length,
    activeMemberships: live.filter((r) => String(r.fields.status) === 'active')
      .length,
  };
}

function auditRow(fields: Record<string, unknown>) {
  const revived = reviveDates(fields);
  return {
    id: String(fields.id),
    actorUserId: asString(fields.actorUserId),
    action: String(fields.action ?? ''),
    outcome: String(fields.outcome ?? 'success'),
    churchId: asString(fields.churchId),
    entityType: String(fields.entityType ?? ''),
    entityId: asString(fields.entityId),
    requestId: asString(fields.requestId),
    reason: asString(fields.reason),
    metadata:
      fields.metadata && typeof fields.metadata === 'object'
        ? (fields.metadata as Record<string, unknown>)
        : {},
    createdAt: revived.createdAt as Date,
  };
}

function matchesAudit(
  fields: Record<string, unknown>,
  query: ListPlatformAuditQuery,
) {
  if (query.from && String(fields.createdAt) < new Date(query.from).toISOString()) {
    return false;
  }
  if (query.to && String(fields.createdAt) > new Date(query.to).toISOString()) {
    return false;
  }
  if (query.action && String(fields.action) !== query.action) return false;
  if (query.outcome && String(fields.outcome ?? 'success') !== query.outcome) {
    return false;
  }
  if (query.entityType && String(fields.entityType) !== query.entityType) {
    return false;
  }
  if (query.churchId && String(fields.churchId) !== query.churchId) return false;
  if (query.actorUserId && String(fields.actorUserId) !== query.actorUserId) {
    return false;
  }
  if (query.q?.trim()) {
    const needle = query.q.trim().toLowerCase();
    const hay = [
      fields.action,
      fields.reason,
      fields.entityType,
      fields.requestId,
      fields.entityId,
    ]
      .map((v) => String(v ?? '').toLowerCase())
      .join(' ');
    if (!hay.includes(needle)) return false;
  }
  return true;
}

export async function listPlatformAuditTwigga(query: ListPlatformAuditQuery) {
  const rows = (await listPlatformDocs(AUDIT, 500))
    .map((r) => ({ ...r.fields, id: String(r.fields.id ?? r.id) }) as Record<string, unknown>)
    .filter((f) => matchesAudit(f, query))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, query.limit).map(auditRow);
}

export async function getPlatformAuditByIdTwigga(id: string) {
  const fields = await getPlatformDoc(AUDIT, id);
  if (!fields) return null;
  return auditRow({ ...fields, id: String(fields.id ?? id) });
}

export async function listPlatformAuditByRequestIdTwigga(
  requestId: string,
  limit = 25,
) {
  const rows = (await listPlatformDocs(AUDIT, 500))
    .filter((r) => String(r.fields.requestId) === requestId)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, limit).map((r) => {
    const row = auditRow({ ...r.fields, id: String(r.fields.id ?? r.id) });
    return {
      id: row.id,
      action: row.action,
      outcome: row.outcome,
      entityType: row.entityType,
      createdAt: row.createdAt,
    };
  });
}

export async function listTenantAuditTwigga(query: ListPlatformAuditQuery) {
  const rows = (await listTenantAudits())
    .filter((f) => matchesAudit(f, query))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows.slice(0, query.limit).map((f) => {
    const row = auditRow(f);
    return {
      id: row.id,
      actorUserId: row.actorUserId,
      action: row.action,
      churchId: row.churchId,
      entityType: row.entityType,
      entityId: row.entityId,
      metadata: row.metadata,
      createdAt: row.createdAt,
    };
  });
}

export async function getTenantAuditByIdTwigga(id: string) {
  const rows = await listTenantAudits();
  const match = rows.find((r) => String(r.id) === id);
  if (!match) return null;
  const row = auditRow(match);
  return {
    id: row.id,
    actorUserId: row.actorUserId,
    action: row.action,
    churchId: row.churchId,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: row.metadata,
    createdAt: row.createdAt,
  };
}

export async function deletePlatformAuditTwigga(before?: Date) {
  const rows = await listPlatformDocs(AUDIT, 500);
  let n = 0;
  for (const row of rows) {
    if (before && String(row.fields.createdAt) > before.toISOString()) continue;
    await deletePlatformDoc(AUDIT, String(row.fields.id ?? row.id));
    n += 1;
  }
  return n;
}

export async function deleteTenantAuditTwigga(before?: Date) {
  let n = 0;
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'audit_events'),
      { limit: 500 },
    );
    for (const row of rows) {
      if (before && String(row.fields.createdAt) > before.toISOString()) continue;
      await deletePlatformDoc(
        churchCollection(churchId, 'audit_events'),
        String(row.fields.id ?? row.id),
      );
      n += 1;
    }
  }
  return n;
}

export async function countPlatformAuditTwigga(before?: Date) {
  const rows = await listPlatformDocs(AUDIT, 500);
  if (!before) return rows.length;
  return rows.filter((r) => String(r.fields.createdAt) <= before.toISOString())
    .length;
}

export async function countTenantAuditTwigga(before?: Date) {
  const rows = await listTenantAudits();
  if (!before) return rows.length;
  return rows.filter((r) => String(r.createdAt) <= before.toISOString()).length;
}

export async function listDistinctAuditEntityTypesTwigga(
  scope: 'platform' | 'tenant',
) {
  const rows =
    scope === 'tenant'
      ? await listTenantAudits()
      : (await listPlatformDocs(AUDIT, 500)).map((r) => r.fields);
  return [...new Set(rows.map((r) => String(r.entityType ?? '')).filter(Boolean))]
    .sort()
    .slice(0, 100);
}

export async function listFindingsTwigga(query: ListFindingsQuery) {
  let rows = await listPlatformDocs(FINDINGS, 500);
  if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  if (query.severity) {
    rows = rows.filter((r) => String(r.fields.severity) === query.severity);
  }
  if (query.churchId) {
    rows = rows.filter((r) => String(r.fields.churchId) === query.churchId);
  }
  rows.sort((a, b) =>
    String(b.fields.lastSeenAt).localeCompare(String(a.fields.lastSeenAt)),
  );
  return rows.slice(0, query.limit).map((r) =>
    reviveDates({ ...r.fields, id: String(r.fields.id ?? r.id) }),
  );
}

export async function getFindingByIdTwigga(id: string) {
  const fields = await getPlatformDoc(FINDINGS, id);
  if (!fields) return null;
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function updateFindingStatusTwigga(
  id: string,
  status: string,
  actorUserId: string,
) {
  const current = await getPlatformDoc(FINDINGS, id);
  if (!current) return;
  const now = new Date().toISOString();
  await setPlatformDoc(FINDINGS, id, {
    ...current,
    status,
    ackBy: status === 'ack' || status === 'resolved' ? actorUserId : current.ackBy,
    ackAt: status === 'ack' || status === 'resolved' ? now : current.ackAt,
    resolvedAt: status === 'resolved' ? now : null,
  });
}

export async function upsertFindingTwigga(input: {
  detectorKey: string;
  severity: string;
  category: string;
  title: string;
  churchId?: string;
  evidence?: Record<string, unknown>;
}) {
  const rows = await listPlatformDocs(FINDINGS, 500);
  const existing = rows.find(
    (r) =>
      String(r.fields.detectorKey) === input.detectorKey &&
      (String(r.fields.status) === 'open' || String(r.fields.status) === 'ack'),
  );
  const now = new Date().toISOString();
  if (existing) {
    const id = String(existing.fields.id ?? existing.id);
    await setPlatformDoc(FINDINGS, id, {
      ...existing.fields,
      lastSeenAt: now,
      severity: input.severity,
      title: input.title,
      evidence: input.evidence ?? {},
      churchId: input.churchId ?? null,
    });
    return id;
  }
  const id = newId();
  await setPlatformDoc(FINDINGS, id, {
    id,
    detectorKey: input.detectorKey,
    severity: input.severity,
    category: input.category,
    title: input.title,
    churchId: input.churchId ?? null,
    evidence: input.evidence ?? {},
    status: 'open',
    firstSeenAt: now,
    lastSeenAt: now,
    resolvedAt: null,
    ackBy: null,
    ackAt: null,
  });
  return id;
}

export async function listOperatorsTwigga() {
  const rows = await listPlatformDocs(OPERATORS, 200);
  const out = [];
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    const account = await twiggaGetDocument(
      'identity/user_accounts',
      String(row.fields.userAccountId),
    );
    out.push({
      id: String(row.fields.id ?? row.id),
      userAccountId: String(row.fields.userAccountId),
      status: String(row.fields.status ?? 'active'),
      permissions: Array.isArray(row.fields.permissions)
        ? row.fields.permissions
        : [],
      createdAt: new Date(String(row.fields.createdAt)),
      email: asString(account?.email),
    });
  }
  out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return out;
}

export async function insertOperatorTwigga(input: {
  userAccountId: string;
  permissions?: string[];
  actorUserId: string;
}) {
  const id = newId();
  const now = new Date().toISOString();
  await setPlatformDoc(OPERATORS, id, {
    id,
    userAccountId: input.userAccountId,
    status: 'active',
    permissions: input.permissions ?? [...DEFAULT_PLATFORM_PERMISSIONS],
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  return id;
}

export async function accessSummaryTwigga() {
  const roleCounts: Array<{ churchId: string; roleCode: string; n: number }> = [];
  for (const churchId of await listChurchIds()) {
    const assignments = await twiggaQueryDocuments(
      churchCollection(churchId, 'role_assignments'),
      { limit: 500 },
    );
    const counts = new Map<string, number>();
    for (const row of assignments) {
      if (row.fields.deletedAt) continue;
      const role = await twiggaGetDocument(
        churchCollection(churchId, 'roles'),
        String(row.fields.roleId),
      );
      const code = String(role?.code ?? 'unknown');
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    for (const [roleCode, n] of counts) {
      roleCounts.push({ churchId, roleCode, n });
    }
  }
  const recentPrivilege = (await listPlatformDocs(AUDIT, 500))
    .filter((r) =>
      [
        'platform.operator.add',
        'platform.tenant.enter',
        'access.role.assign',
        'access.role.revoke',
      ].includes(String(r.fields.action)),
    )
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    )
    .slice(0, 30)
    .map((r) => ({
      id: String(r.fields.id ?? r.id),
      action: String(r.fields.action),
      actorUserId: asString(r.fields.actorUserId),
      churchId: asString(r.fields.churchId),
      createdAt: new Date(String(r.fields.createdAt)),
      metadata:
        r.fields.metadata && typeof r.fields.metadata === 'object'
          ? (r.fields.metadata as Record<string, unknown>)
          : {},
    }));
  return { roleCounts, recentPrivilege };
}

export async function listMetricSeriesTwigga(
  metricKey: string,
  sinceDate: string,
) {
  const rows = await listPlatformDocs(METRICS, 500);
  return rows
    .filter(
      (r) =>
        String(r.fields.metricKey) === metricKey &&
        String(r.fields.snapshotDate) >= sinceDate &&
        !r.fields.churchId,
    )
    .sort((a, b) =>
      String(a.fields.snapshotDate).localeCompare(String(b.fields.snapshotDate)),
    )
    .map((r) => ({
      snapshotDate: String(r.fields.snapshotDate),
      value: Number(r.fields.value ?? 0),
      churchId: asString(r.fields.churchId),
    }));
}

export async function upsertMetricSnapshotTwigga(input: {
  snapshotDate: string;
  metricKey: string;
  value: number;
  churchId?: string;
}) {
  const rows = await listPlatformDocs(METRICS, 500);
  const existing = rows.find(
    (r) =>
      String(r.fields.snapshotDate) === input.snapshotDate &&
      String(r.fields.metricKey) === input.metricKey &&
      (input.churchId
        ? String(r.fields.churchId) === input.churchId
        : !r.fields.churchId),
  );
  if (existing) {
    const id = String(existing.fields.id ?? existing.id);
    await setPlatformDoc(METRICS, id, { ...existing.fields, value: input.value });
    return;
  }
  const id = newId();
  await setPlatformDoc(METRICS, id, {
    id,
    snapshotDate: input.snapshotDate,
    metricKey: input.metricKey,
    churchId: input.churchId ?? null,
    value: input.value,
    createdAt: new Date().toISOString(),
  });
}

export async function recentFindingsTwigga(limit: number) {
  const rows = (await listPlatformDocs(FINDINGS, 500))
    .filter((r) => String(r.fields.status) === 'open')
    .sort((a, b) =>
      String(b.fields.lastSeenAt).localeCompare(String(a.fields.lastSeenAt)),
    );
  return rows
    .slice(0, limit)
    .map((r) => reviveDates({ ...r.fields, id: String(r.fields.id ?? r.id) }));
}

export async function countRoleAssignAuditsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (await listTenantAudits()).filter(
    (r) =>
      String(r.createdAt ?? '') >= sinceIso &&
      String(r.action ?? '').includes('.role.'),
  ).length;
}

export async function countExportsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (await listTenantAudits()).filter(
    (r) =>
      String(r.createdAt ?? '') >= sinceIso &&
      String(r.action ?? '').startsWith('exports.'),
  ).length;
}

export async function findChurchBySlugTwigga(slug: string) {
  const indexed = await twiggaGetDocument('church_slug_index', slug);
  if (!indexed || indexed.deletedAt) return null;
  return { id: String(indexed.churchId) };
}

export async function findUserAccountByEmailTwigga(email: string) {
  const rows = await twiggaQueryDocuments('identity/user_accounts', {
    filters: [{ fieldPath: 'email', op: '==', value: email }],
    limit: 10,
  });
  const match = rows.find((r) => !r.fields.deletedAt);
  return match ? { id: String(match.fields.id ?? match.id) } : null;
}

export async function findUserAccountByPhoneTwigga(phoneE164: string) {
  const rows = await twiggaQueryDocuments('identity/user_accounts', {
    filters: [{ fieldPath: 'phoneE164', op: '==', value: phoneE164 }],
    limit: 10,
  });
  const match = rows.find((r) => !r.fields.deletedAt);
  return match ? { id: String(match.fields.id ?? match.id) } : null;
}

export async function insertChurchTwigga(input: {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  defaultLocale: string;
  actorUserId: string;
  lifecycleStatus?: string;
}) {
  const now = new Date().toISOString();
  const lifecycleStatus = input.lifecycleStatus ?? 'active';
  await twiggaSetDocument(churchCollection(input.id, 'church_profile'), 'self', {
    id: input.id,
    churchId: input.id,
    name: input.name,
    shortName: null,
    displayName: null,
    slug: input.slug,
    timezone: input.timezone,
    defaultLocale: input.defaultLocale,
    lifecycleStatus,
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await twiggaSetDocument(churchCollection(input.id, 'church_settings'), 'self', {
    id: newId(),
    churchId: input.id,
    settings: {},
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await twiggaSetDocument('church_slug_index', input.slug, {
    id: input.slug,
    slug: input.slug,
    churchId: input.id,
    deletedAt: null,
    updatedAt: now,
  });
  await twiggaSetDocument(CHURCH_INDEX, input.id, {
    id: input.id,
    churchId: input.id,
    name: input.name,
    slug: input.slug,
    timezone: input.timezone,
    defaultLocale: input.defaultLocale,
    lifecycleStatus,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
}

export async function bootstrapChurchRolesTwigga(
  churchId: string,
  actorUserId: string,
): Promise<{ administratorRoleId: string; memberRoleId: string }> {
  let administratorRoleId = '';
  let memberRoleId = '';
  const now = new Date().toISOString();
  for (const roleDef of DEFAULT_CHURCH_ROLES) {
    const roleId = newId();
    await twiggaSetDocument(churchCollection(churchId, 'roles'), roleId, {
      id: roleId,
      churchId,
      code: roleDef.code,
      name: roleDef.name,
      permissionCodes: [...roleDef.permissions],
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      deletedAt: null,
    });
    await twiggaSetDocument('role_index', roleId, {
      id: roleId,
      churchId,
      deletedAt: null,
      updatedAt: now,
    });
    if (roleDef.code === 'church_administrator') administratorRoleId = roleId;
    if (roleDef.code === 'member') memberRoleId = roleId;
  }
  if (!administratorRoleId || !memberRoleId) {
    throw new Error('Failed to bootstrap required church roles');
  }
  return { administratorRoleId, memberRoleId };
}

export async function insertChurchAdminBundleTwigga(input: {
  churchId: string;
  actorUserId: string;
  administratorRoleId: string;
  personId: string;
  userAccountId: string;
  displayName: string;
  email: string;
  phoneE164?: string | null;
}) {
  const now = new Date().toISOString();
  await twiggaSetDocument(churchCollection(input.churchId, 'people'), input.personId, {
    id: input.personId,
    churchId: input.churchId,
    displayName: input.displayName,
    fullName: input.displayName,
    dateOfBirth: null,
    gender: null,
    preferredLocale: 'en',
    directoryOptIn: false,
    photoMediaId: null,
    contacts: [],
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  await twiggaSetDocument('identity/user_accounts', input.userAccountId, {
    id: input.userAccountId,
    email: input.email,
    phoneE164: input.phoneE164 ?? null,
    status: 'active',
    preferredLocale: 'en',
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  const orgId = newId();
  await twiggaSetDocument(
    churchCollection(input.churchId, 'organisation_users'),
    orgId,
    {
      id: orgId,
      churchId: input.churchId,
      userAccountId: input.userAccountId,
      personId: input.personId,
      status: 'active',
      email: input.email,
      phoneE164: input.phoneE164 ?? null,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
  const membershipId = newId();
  await twiggaSetDocument(
    churchCollection(input.churchId, 'memberships'),
    membershipId,
    {
      id: membershipId,
      churchId: input.churchId,
      personId: input.personId,
      membershipType: 'individual',
      status: 'active',
      effectiveFrom: now.slice(0, 10),
      effectiveTo: null,
      history: [],
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
  const assignmentId = newId();
  await twiggaSetDocument(
    churchCollection(input.churchId, 'role_assignments'),
    assignmentId,
    {
      id: assignmentId,
      churchId: input.churchId,
      userAccountId: input.userAccountId,
      roleId: input.administratorRoleId,
      scopeType: 'church',
      organisationalUnitId: null,
      sourceAppointmentId: null,
      effectiveFrom: now,
      effectiveTo: null,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorUserId,
      updatedBy: input.actorUserId,
      deletedAt: null,
    },
  );
}

export async function insertDefaultEventTypesTwigga(
  churchId: string,
  actorUserId: string,
) {
  const defaults = [
    { code: 'sunday_service', name: 'Sunday Service' },
    { code: 'midweek_service', name: 'Midweek Service' },
    { code: 'special_event', name: 'Special Event' },
    { code: 'ministry_meeting', name: 'Ministry Meeting' },
  ] as const;
  const now = new Date().toISOString();
  for (const row of defaults) {
    const id = newId();
    await twiggaSetDocument(churchCollection(churchId, 'event_types'), id, {
      id,
      churchId,
      code: row.code,
      name: row.name,
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
      deletedAt: null,
    });
  }
}

export async function findActivePlatformOperatorTwigga(userAccountId: string) {
  const rows = await listPlatformDocs(OPERATORS, 200);
  const match = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.userAccountId) === userAccountId &&
      String(r.fields.status) === 'active',
  );
  if (!match) return null;
  return {
    id: String(match.fields.id ?? match.id),
    userAccountId: String(match.fields.userAccountId),
    status: String(match.fields.status),
    permissions: Array.isArray(match.fields.permissions)
      ? match.fields.permissions.filter((p): p is string => typeof p === 'string')
      : [],
  };
}

export async function listActiveBreakGlassPermissionsTwigga(
  operatorUserId: string,
) {
  const rows = await listPlatformDocs('platform/break_glass', 200);
  const now = Date.now();
  const merged = new Set<string>();
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.operatorUserId) !== operatorUserId) continue;
    if (String(row.fields.status) !== 'active') continue;
    if (new Date(String(row.fields.expiresAt)).getTime() <= now) continue;
    const perms = Array.isArray(row.fields.permissions)
      ? row.fields.permissions
      : [];
    for (const p of perms) {
      if (typeof p === 'string') merged.add(p);
    }
  }
  return [...merged];
}

export { isoPatch };
