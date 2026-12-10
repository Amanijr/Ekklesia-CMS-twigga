import {
  twiggaDeleteDocument,
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
  type TwiggaQueryFilter,
} from '@/platform/twigga/document';

const DATE_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  'startedAt',
  'expiresAt',
  'revokedAt',
  'resolvedAt',
  'ackAt',
  'firstSeenAt',
  'lastSeenAt',
  'emailVerifiedAt',
  'emailVerifyExpiresAt',
  'assignedAt',
  'decidedAt',
  'completedAt',
  'dueAt',
  'processedAt',
  'receivedAt',
  'lastUsedAt',
  'sentAt',
  'approvedAt',
  'rejectedAt',
  'verifiedAt',
]);

export function reviveDates(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...fields };
  for (const [key, value] of Object.entries(out)) {
    if (value == null) continue;
    if (DATE_KEYS.has(key) && typeof value === 'string') {
      out[key] = new Date(value);
    }
  }
  return out;
}

export function isoPatch(
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch };
  for (const [key, value] of Object.entries(out)) {
    if (value instanceof Date) out[key] = value.toISOString();
  }
  return out;
}

export async function listPlatformDocs(
  collectionPath: string,
  limit = 500,
  filters?: TwiggaQueryFilter[],
) {
  return twiggaQueryDocuments(collectionPath, { limit, filters });
}

export async function getPlatformDoc(
  collectionPath: string,
  id: string,
) {
  return twiggaGetDocument(collectionPath, id);
}

export async function setPlatformDoc(
  collectionPath: string,
  id: string,
  fields: Record<string, unknown>,
) {
  await twiggaSetDocument(collectionPath, id, fields);
}

export async function deletePlatformDoc(
  collectionPath: string,
  id: string,
) {
  await twiggaDeleteDocument(collectionPath, id);
}

export async function listChurchIds(): Promise<string[]> {
  const rows = await twiggaQueryDocuments('church_index', { limit: 500 });
  return rows
    .filter((r) => !r.fields.deletedAt)
    .map((r) => String(r.fields.churchId ?? r.fields.id ?? r.id));
}
