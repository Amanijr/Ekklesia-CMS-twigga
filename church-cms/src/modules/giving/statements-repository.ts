import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';
import type { StatementSnapshot } from './statement-types';

export async function listAttributedOfferingsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  
    return twigga.listAttributedOfferingsInPeriodTwigga(
      ctx,
      personId,
      periodFrom,
      periodTo,
    );
}

export async function listVerifiedPartnershipContributionsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  
    return twigga.listVerifiedPartnershipContributionsInPeriodTwigga(
      ctx,
      personId,
      periodFrom,
      periodTo,
    );
}

export async function listPostedProjectContributionsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  
    return twigga.listPostedProjectContributionsInPeriodTwigga(
      ctx,
      personId,
      periodFrom,
      periodTo,
    );
}

export async function insertGivingStatement(
  db: Db,
  ctx: Ctx,
  personId: string,
  snapshot: StatementSnapshot,
) {
  
    return twigga.insertGivingStatementTwigga(ctx, personId, snapshot);
}

export async function listGivingStatementsForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  
    return twigga.listGivingStatementsForPersonTwigga(ctx, personId, limit);
}

export async function getGivingStatementForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  
    return twigga.getGivingStatementForPersonTwigga(ctx, personId, id);
}
