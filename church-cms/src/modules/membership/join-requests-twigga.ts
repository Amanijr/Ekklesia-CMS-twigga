import { churchCollection } from '@/platform/db/tenant-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { getChurchByIdTwigga } from '@/modules/churches/repository-twigga';
import { listChurchIds } from '@/platform/twigga/platform-docs';

const COLLECTION = 'join_requests';
const INDEX = 'identity/join_request_index';

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export type JoinRequestDoc = {
  id: string;
  churchId: string;
  displayName: string;
  email: string | null;
  phoneE164: string | null;
  preferredLocale: string;
  status: string;
  applicantAccessTokenHash: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  decidedByUserId: string | null;
  personId: string | null;
  userAccountId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

function toDoc(fields: Record<string, unknown>, id: string): JoinRequestDoc {
  return {
    id: String(fields.id ?? id),
    churchId: String(fields.churchId),
    displayName: String(fields.displayName ?? ''),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    preferredLocale: String(fields.preferredLocale ?? 'sw'),
    status: String(fields.status ?? 'pending'),
    applicantAccessTokenHash: asString(fields.applicantAccessTokenHash),
    decisionReason: asString(fields.decisionReason),
    decidedAt: asString(fields.decidedAt),
    decidedByUserId: asString(fields.decidedByUserId),
    personId: asString(fields.personId),
    userAccountId: asString(fields.userAccountId),
    createdAt: String(fields.createdAt ?? new Date().toISOString()),
    updatedAt: String(fields.updatedAt ?? new Date().toISOString()),
    deletedAt: asString(fields.deletedAt),
  };
}

export async function searchPublicChurchesTwigga(q: string, limit: number) {
  const needle = q.trim().toLowerCase();
  const ids = await listChurchIds();
  const items: Array<{
    id: string;
    name: string;
    slug: string;
    timezone: string;
    defaultLocale: string;
  }> = [];
  for (const churchId of ids) {
    const church = await getChurchByIdTwigga(churchId);
    if (!church) continue;
    if (church.lifecycleStatus !== 'active') continue;
    if (
      !church.name.toLowerCase().includes(needle) &&
      !church.slug.toLowerCase().includes(needle)
    ) {
      continue;
    }
    items.push({
      id: church.id,
      name: church.name,
      slug: church.slug,
      timezone: church.timezone,
      defaultLocale: church.defaultLocale,
    });
  }
  items.sort((a, b) => a.name.localeCompare(b.name));
  return items.slice(0, limit);
}

export async function findPendingJoinRequestTwigga(
  churchId: string,
  phoneE164: string,
  email: string | null,
): Promise<JoinRequestDoc | null> {
  const rows = await twiggaQueryDocuments(path(churchId), { limit: 200 });
  const match = rows.find((r) => {
    if (r.fields.deletedAt) return false;
    if (String(r.fields.status) !== 'pending') return false;
    if (String(r.fields.churchId) !== churchId) return false;
    if (String(r.fields.phoneE164 ?? '') === phoneE164) return true;
    if (email && String(r.fields.email ?? '') === email) return true;
    return false;
  });
  return match ? toDoc(match.fields, match.id) : null;
}

export async function insertJoinRequestTwigga(doc: JoinRequestDoc): Promise<void> {
  await twiggaSetDocument(path(doc.churchId), doc.id, { ...doc });
  await twiggaSetDocument(INDEX, doc.id, {
    id: doc.id,
    churchId: doc.churchId,
    deletedAt: null,
    updatedAt: doc.updatedAt,
  });
}

export async function getJoinRequestByIdTwigga(
  requestId: string,
): Promise<JoinRequestDoc | null> {
  const indexed = await twiggaGetDocument(INDEX, requestId);
  const churchId = asString(indexed?.churchId);
  if (!churchId || indexed?.deletedAt) return null;
  const fields = await twiggaGetDocument(path(churchId), requestId);
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== churchId) return null;
  return toDoc(fields, requestId);
}

export async function getJoinRequestInChurchTwigga(
  churchId: string,
  requestId: string,
): Promise<JoinRequestDoc | null> {
  const fields = await twiggaGetDocument(path(churchId), requestId);
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== churchId) return null;
  return toDoc(fields, requestId);
}

export async function listJoinRequestsTwigga(
  churchId: string,
  status: string | undefined,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(path(churchId), { limit: 200 });
  return rows
    .map((r) => toDoc(r.fields, r.id))
    .filter((d) => !d.deletedAt && d.churchId === churchId)
    .filter((d) => (status ? d.status === status : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

export async function updateJoinRequestTwigga(
  doc: JoinRequestDoc,
  patch: Partial<JoinRequestDoc>,
): Promise<void> {
  const next = {
    ...doc,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await twiggaSetDocument(path(doc.churchId), doc.id, { ...next });
}
