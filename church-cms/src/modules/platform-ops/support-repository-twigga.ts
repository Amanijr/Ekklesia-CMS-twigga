import { newId } from '@/platform/db/ids';
import { isUnexpiredActiveSupportSession } from './support-sessions-query';
import {
  getPlatformDoc,
  isoPatch,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';

const CASES = 'platform/support_cases';
const SESSIONS = 'platform/support_sessions';
const BREAK_GLASS = 'platform/break_glass';
const REVIEWS = 'platform/access_reviews';

function row(fields: Record<string, unknown>, id: string) {
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function nextCaseNumberTwigga(): Promise<string> {
  const year = new Date().getUTCFullYear();
  const rows = await listPlatformDocs(CASES, 500);
  const seq =
    rows.filter((r) =>
      String(r.fields.caseNumber ?? '').startsWith(`SUP-${year}-`),
    ).length + 1;
  return `SUP-${year}-${String(seq).padStart(5, '0')}`;
}

export async function insertSupportCaseTwigga(input: {
  id: string;
  caseNumber: string;
  title: string;
  description?: string | null;
  priority: string;
  severity: string;
  churchId?: string | null;
  reporterUserId: string;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(CASES, input.id, {
    id: input.id,
    caseNumber: input.caseNumber,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    severity: input.severity,
    churchId: input.churchId ?? null,
    reporterUserId: input.reporterUserId,
    status: 'open',
    assignedOperatorUserId: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.reporterUserId,
    updatedBy: input.reporterUserId,
    deletedAt: null,
  });
}

export async function listSupportCasesTwigga(query: {
  status?: string;
  churchId?: string;
  limit: number;
}) {
  let rows = (await listPlatformDocs(CASES, 500)).filter(
    (r) => !r.fields.deletedAt,
  );
  if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  if (query.churchId) {
    rows = rows.filter((r) => String(r.fields.churchId) === query.churchId);
  }
  rows.sort((a, b) =>
    String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
  );
  return rows
    .slice(0, query.limit)
    .map((r) => row(r.fields, r.id));
}

export async function getSupportCaseByIdTwigga(id: string) {
  const fields = await getPlatformDoc(CASES, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function updateSupportCaseTwigga(
  id: string,
  patch: Partial<{
    title: string;
    description: string | null;
    status: string;
    priority: string;
    severity: string;
    assignedOperatorUserId: string | null;
    churchId: string | null;
    resolvedAt: Date | null;
    updatedBy: string;
  }>,
) {
  const current = await getPlatformDoc(CASES, id);
  if (!current) return;
  await setPlatformDoc(CASES, id, {
    ...current,
    ...isoPatch(patch as Record<string, unknown>),
    updatedAt: new Date().toISOString(),
  });
}

export async function insertSupportSessionTwigga(input: {
  id: string;
  caseId?: string | null;
  churchId: string;
  operatorUserId: string;
  purpose: string;
  accessLevel: string;
  expiresAt: Date;
  approvedByUserId?: string | null;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(SESSIONS, input.id, {
    id: input.id,
    caseId: input.caseId ?? null,
    churchId: input.churchId,
    operatorUserId: input.operatorUserId,
    purpose: input.purpose,
    accessLevel: input.accessLevel,
    status: 'active',
    approvedByUserId: input.approvedByUserId ?? input.operatorUserId,
    startedAt: now,
    expiresAt: input.expiresAt.toISOString(),
    revokedAt: null,
    revokeReason: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.operatorUserId,
    updatedBy: input.operatorUserId,
    deletedAt: null,
  });
}

export async function listSupportSessionsTwigga(query: {
  status?: string;
  churchId?: string;
  limit: number;
}) {
  let rows = (await listPlatformDocs(SESSIONS, 500)).filter(
    (r) => !r.fields.deletedAt,
  );
  if (query.status === 'active') {
    const now = Date.now();
    rows = rows.filter((r) => isUnexpiredActiveSupportSession(r.fields, now));
  } else if (query.status) {
    rows = rows.filter((r) => String(r.fields.status) === query.status);
  }
  if (query.churchId) {
    rows = rows.filter((r) => String(r.fields.churchId) === query.churchId);
  }
  rows.sort((a, b) =>
    String(b.fields.startedAt).localeCompare(String(a.fields.startedAt)),
  );
  return rows.slice(0, query.limit).map((r) => row(r.fields, r.id));
}

export async function getSupportSessionByIdTwigga(id: string) {
  const fields = await getPlatformDoc(SESSIONS, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function revokeSupportSessionTwigga(
  id: string,
  reason: string,
  actorUserId: string,
) {
  const current = await getPlatformDoc(SESSIONS, id);
  if (!current) return;
  const now = new Date().toISOString();
  await setPlatformDoc(SESSIONS, id, {
    ...current,
    status: 'revoked',
    revokedAt: now,
    revokeReason: reason,
    updatedBy: actorUserId,
    updatedAt: now,
  });
}

export async function expireDueSupportSessionsTwigga() {
  const rows = await listPlatformDocs(SESSIONS, 500);
  const now = Date.now();
  for (const rowDoc of rows) {
    if (rowDoc.fields.deletedAt) continue;
    if (String(rowDoc.fields.status) !== 'active') continue;
    if (new Date(String(rowDoc.fields.expiresAt)).getTime() >= now) continue;
    const id = String(rowDoc.fields.id ?? rowDoc.id);
    await setPlatformDoc(SESSIONS, id, {
      ...rowDoc.fields,
      status: 'expired',
      updatedAt: new Date().toISOString(),
    });
  }
}

export async function findActiveSupportSessionTwigga(
  operatorUserId: string,
  churchId: string,
) {
  await expireDueSupportSessionsTwigga();
  const rows = (await listPlatformDocs(SESSIONS, 500))
    .filter((r) => {
      if (r.fields.deletedAt) return false;
      if (String(r.fields.operatorUserId) !== operatorUserId) return false;
      if (String(r.fields.churchId) !== churchId) return false;
      if (String(r.fields.status) !== 'active') return false;
      return new Date(String(r.fields.expiresAt)).getTime() > Date.now();
    })
    .sort((a, b) =>
      String(b.fields.startedAt).localeCompare(String(a.fields.startedAt)),
    );
  const match = rows[0];
  if (!match) return null;
  return {
    id: String(match.fields.id ?? match.id),
    accessLevel: String(match.fields.accessLevel),
    expiresAt: new Date(String(match.fields.expiresAt)),
    status: String(match.fields.status),
    churchId: String(match.fields.churchId),
  };
}

export async function listActiveBreakGlassPermissionsTwigga(
  operatorUserId: string,
): Promise<string[]> {
  const rows = await listPlatformDocs(BREAK_GLASS, 200);
  const now = Date.now();
  const merged = new Set<string>();
  for (const r of rows) {
    if (r.fields.deletedAt) continue;
    if (String(r.fields.operatorUserId) !== operatorUserId) continue;
    if (String(r.fields.status) !== 'active') continue;
    if (new Date(String(r.fields.expiresAt)).getTime() <= now) continue;
    const perms = Array.isArray(r.fields.permissions)
      ? r.fields.permissions
      : [];
    for (const p of perms) {
      if (typeof p === 'string') merged.add(p);
    }
  }
  return [...merged];
}

export async function insertBreakGlassGrantTwigga(input: {
  id: string;
  operatorUserId: string;
  reason: string;
  permissions: string[];
  expiresAt: Date;
  approvedByUserId: string;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(BREAK_GLASS, input.id, {
    id: input.id,
    operatorUserId: input.operatorUserId,
    reason: input.reason,
    permissions: input.permissions,
    status: 'active',
    approvedByUserId: input.approvedByUserId,
    expiresAt: input.expiresAt.toISOString(),
    revokedAt: null,
    revokeReason: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.approvedByUserId,
    updatedBy: input.approvedByUserId,
    deletedAt: null,
  });
}

export async function listBreakGlassGrantsTwigga(limit: number) {
  const rows = (await listPlatformDocs(BREAK_GLASS, 500))
    .filter((r) => !r.fields.deletedAt)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, limit).map((r) => row(r.fields, r.id));
}

export async function getBreakGlassByIdTwigga(id: string) {
  const fields = await getPlatformDoc(BREAK_GLASS, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function revokeBreakGlassTwigga(
  id: string,
  reason: string,
  actorUserId: string,
) {
  const current = await getPlatformDoc(BREAK_GLASS, id);
  if (!current) return;
  const now = new Date().toISOString();
  await setPlatformDoc(BREAK_GLASS, id, {
    ...current,
    status: 'revoked',
    revokedAt: now,
    revokeReason: reason,
    updatedBy: actorUserId,
    updatedAt: now,
  });
}

export async function insertAccessReviewTwigga(input: {
  id: string;
  title: string;
  scope: string;
  dueAt?: Date | null;
  reviewerUserId: string;
  snapshot: Record<string, unknown>;
}) {
  const now = new Date().toISOString();
  await setPlatformDoc(REVIEWS, input.id, {
    id: input.id,
    title: input.title,
    scope: input.scope,
    status: 'open',
    dueAt: input.dueAt ? input.dueAt.toISOString() : null,
    reviewerUserId: input.reviewerUserId,
    snapshot: input.snapshot,
    findingsSummary: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: input.reviewerUserId,
    updatedBy: input.reviewerUserId,
    deletedAt: null,
  });
}

export async function listAccessReviewsTwigga(limit: number) {
  const rows = (await listPlatformDocs(REVIEWS, 500))
    .filter((r) => !r.fields.deletedAt)
    .sort((a, b) =>
      String(b.fields.createdAt).localeCompare(String(a.fields.createdAt)),
    );
  return rows.slice(0, limit).map((r) => row(r.fields, r.id));
}

export async function getAccessReviewByIdTwigga(id: string) {
  const fields = await getPlatformDoc(REVIEWS, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function completeAccessReviewTwigga(
  id: string,
  findingsSummary: string,
  actorUserId: string,
) {
  const current = await getPlatformDoc(REVIEWS, id);
  if (!current) return;
  const now = new Date().toISOString();
  await setPlatformDoc(REVIEWS, id, {
    ...current,
    status: 'completed',
    findingsSummary,
    completedAt: now,
    reviewerUserId: actorUserId,
    updatedBy: actorUserId,
    updatedAt: now,
  });
}

export { newId };
