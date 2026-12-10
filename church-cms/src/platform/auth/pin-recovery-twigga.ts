import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { newId } from '@/platform/db/ids';

const COLLECTION = 'identity/pin_recovery';

export async function insertPinRecoveryTokenTwigga(input: {
  userAccountId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<string> {
  const id = newId();
  await twiggaSetDocument(COLLECTION, input.tokenHash, {
    id,
    userAccountId: input.userAccountId,
    tokenHash: input.tokenHash,
    expiresAt: input.expiresAt.toISOString(),
    usedAt: null,
    createdAt: new Date().toISOString(),
  });
  return id;
}

export async function findValidPinRecoveryTokenTwigga(tokenHash: string) {
  const fields = await twiggaGetDocument(COLLECTION, tokenHash);
  if (!fields || fields.usedAt) return null;
  const expiresAt = new Date(String(fields.expiresAt));
  if (!(expiresAt.getTime() > Date.now())) return null;
  return {
    id: String(fields.id ?? tokenHash),
    userAccountId: String(fields.userAccountId),
    tokenHash,
    expiresAt,
    usedAt: null as Date | null,
  };
}

export async function markPinRecoveryUsedTwigga(
  tokenHash: string,
  usedAt: Date,
): Promise<void> {
  const fields = await twiggaGetDocument(COLLECTION, tokenHash);
  if (!fields) return;
  await twiggaSetDocument(COLLECTION, tokenHash, {
    ...fields,
    usedAt: usedAt.toISOString(),
  });
}

export async function markOutstandingPinRecoveryUsedTwigga(
  userAccountId: string,
  usedAt: Date,
): Promise<void> {
  const rows = await twiggaQueryDocuments(COLLECTION, { limit: 200 });
  for (const row of rows) {
    if (String(row.fields.userAccountId ?? '') !== userAccountId) continue;
    if (row.fields.usedAt) continue;
    const id = String(row.fields.tokenHash ?? row.id);
    await twiggaSetDocument(COLLECTION, id, {
      ...row.fields,
      usedAt: usedAt.toISOString(),
    });
  }
}
