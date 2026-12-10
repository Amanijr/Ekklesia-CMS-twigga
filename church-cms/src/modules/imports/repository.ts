import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';

export async function getJob(db: Db, ctx: Ctx, jobId: string) {
  
    const doc = await twigga.getImportJobTwigga(ctx, jobId);
    return doc ? twigga.importJobRowFromDoc(doc) : null;
}

export async function insertMembersImportJob(
  db: Db,
  ctx: Ctx,
  rows: Record<string, string>[],
) {
  
    return twigga.insertMembersImportJobTwigga(ctx, rows);
}

export async function replaceRowResults(
  db: Db,
  jobId: string,
  rows: Array<{
    rowNumber: number;
    status: string;
    payload: unknown;
    errorCode: string | null;
  }>,
  ctx?: Ctx,
) {
  
    if (!ctx) return;
    await twigga.replaceRowResultsTwigga(ctx, jobId, rows);
    return;
}

export async function listRowResults(db: Db, jobId: string, ctx?: Ctx) {
  
    if (!ctx) return [];
    const doc = await twigga.getImportJobTwigga(ctx, jobId);
    if (!doc) return [];
    return doc.rowResults
      .slice()
      .sort((a, b) => a.rowNumber - b.rowNumber)
      .map((r) => ({
        id: r.id,
        jobId,
        rowNumber: r.rowNumber,
        status: r.status,
        payload: r.payload,
        errorCode: r.errorCode,
      }));
}

export async function setJobStatus(
  db: Db,
  ctx: Ctx,
  jobId: string,
  status: string,
  finished = false,
) {
  
    await twigga.setImportJobStatusTwigga(ctx, jobId, status, finished);
    return;
}

export async function findPersonIdByPhone(db: Db, ctx: Ctx, phoneE164: string) {
  
    const { findPersonIdByContactTwigga } = await import(
      '@/modules/people/repository-twigga'
    );
    return findPersonIdByContactTwigga(ctx, 'phone', phoneE164);
}

export async function findPersonIdByEmail(db: Db, ctx: Ctx, email: string) {
  
    const { findPersonIdByContactTwigga } = await import(
      '@/modules/people/repository-twigga'
    );
    return findPersonIdByContactTwigga(ctx, 'email', email);
}
