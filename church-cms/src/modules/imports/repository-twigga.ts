import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { getMediaStorage } from '@/modules/media/storage';

const COLLECTION = 'import_jobs';

export type ImportRowResultDoc = {
  id: string;
  rowNumber: number;
  status: string;
  payload: unknown;
  errorCode: string | null;
};

export type ImportJobDoc = {
  id: string;
  churchId: string;
  mediaAssetId: string | null;
  storageKey: string | null;
  jobType: string;
  status: string;
  sourceSnapshot: unknown[];
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  rowResults: ImportRowResultDoc[];
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toImportJobDoc(fields: Record<string, unknown>): ImportJobDoc {
  const rowResults = Array.isArray(fields.rowResults) ? fields.rowResults : [];
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    mediaAssetId: asString(fields.mediaAssetId),
    storageKey: asString(fields.storageKey),
    jobType: String(fields.jobType),
    status: String(fields.status),
    sourceSnapshot: Array.isArray(fields.sourceSnapshot)
      ? fields.sourceSnapshot
      : [],
    startedAt: asString(fields.startedAt),
    finishedAt: asString(fields.finishedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    rowResults: rowResults
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .map((r) => ({
        id: String(r.id),
        rowNumber: Number(r.rowNumber),
        status: String(r.status),
        payload: r.payload,
        errorCode: asString(r.errorCode),
      })),
  };
}

export function importJobRowFromDoc(doc: ImportJobDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    mediaAssetId: doc.mediaAssetId,
    jobType: doc.jobType,
    status: doc.status,
    sourceSnapshot: doc.sourceSnapshot,
    startedAt: doc.startedAt ? new Date(doc.startedAt) : null,
    finishedAt: doc.finishedAt ? new Date(doc.finishedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function getImportJobTwigga(ctx: Ctx, jobId: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), jobId);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toImportJobDoc(fields);
}

export async function insertMembersImportJobTwigga(
  ctx: Ctx,
  rows: Record<string, string>[],
): Promise<string> {
  const jobId = newId();
  const mediaId = newId();
  const storageKey = `imports/${ctx.churchId}/${jobId}.json`;
  const bytes = Buffer.from(JSON.stringify(rows), 'utf8');
  await getMediaStorage().put(storageKey, bytes, {
    contentType: 'application/json',
  });
  const now = new Date().toISOString();
  const doc: ImportJobDoc = {
    id: jobId,
    churchId: ctx.churchId,
    mediaAssetId: mediaId,
    storageKey,
    jobType: 'members_excel',
    status: 'uploaded',
    sourceSnapshot: rows,
    startedAt: now,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    rowResults: [],
  };
  await twiggaSetDocument(path(ctx.churchId), jobId, { ...doc });
  return jobId;
}

export async function replaceRowResultsTwigga(
  ctx: Ctx,
  jobId: string,
  rows: Array<{
    rowNumber: number;
    status: string;
    payload: unknown;
    errorCode: string | null;
  }>,
): Promise<void> {
  const current = await getImportJobTwigga(ctx, jobId);
  if (!current) return;
  await twiggaSetDocument(path(ctx.churchId), jobId, {
    ...current,
    rowResults: rows.map((row) => ({
      id: newId(),
      rowNumber: row.rowNumber,
      status: row.status,
      payload: row.payload,
      errorCode: row.errorCode,
    })),
    updatedAt: new Date().toISOString(),
  });
}

export async function setImportJobStatusTwigga(
  ctx: Ctx,
  jobId: string,
  status: string,
  finished = false,
): Promise<void> {
  const current = await getImportJobTwigga(ctx, jobId);
  if (!current) return;
  const now = new Date().toISOString();
  await twiggaSetDocument(path(ctx.churchId), jobId, {
    ...current,
    status,
    updatedAt: now,
    updatedBy: ctx.actor.userAccountId,
    ...(finished ? { finishedAt: now } : {}),
  });
}
