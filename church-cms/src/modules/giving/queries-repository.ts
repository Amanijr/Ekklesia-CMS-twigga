import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';
import type { FinancialQueryStatus } from './constants';
import type { CreateFinancialQueryBody } from './schemas';

export async function listQueriesForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  
    return twigga.listQueriesForPersonTwigga(ctx, personId, limit);
}

export async function insertFinancialQuery(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreateFinancialQueryBody,
) {
  
    return twigga.insertFinancialQueryTwigga(ctx, personId, body);
}

export async function getQueryForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  
    return twigga.getQueryForPersonTwigga(ctx, personId, id);
}

export async function getQueryInChurch(db: Db, ctx: Ctx, id: string) {
  
    return twigga.getQueryInChurchTwigga(ctx, id);
}

export async function listQueriesForChurch(
  db: Db,
  ctx: Ctx,
  opts: { status?: FinancialQueryStatus; limit: number },
) {
  
    return twigga.listQueriesForChurchTwigga(ctx, opts);
}

export async function updateFinancialQueryStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  input: {
    status: FinancialQueryStatus;
    resolutionNote?: string | null;
    clearResolution?: boolean;
  },
) {
  
    return twigga.updateFinancialQueryStatusTwigga(ctx, id, input);
}
