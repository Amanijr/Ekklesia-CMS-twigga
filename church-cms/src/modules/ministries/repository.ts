import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';

/** Active organisational unit ids for a person (feed / audience helpers). */
export async function listActiveUnitIdsForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
): Promise<string[]> {
  
    return twigga.listActiveUnitIdsForPersonTwigga(ctx, personId);
}

export async function listParticipationsForUnit(
  db: Db,
  ctx: Ctx,
  organisationalUnitId: string,
) {
  
    return twigga.listParticipationsForUnitTwigga(ctx, organisationalUnitId);
}

export async function getParticipationById(db: Db, ctx: Ctx, participationId: string) {
  
    const doc = await twigga.getParticipationTwigga(ctx, participationId);
    return doc ? twigga.participationRowFromDoc(doc) : null;
}

export async function insertParticipation(
  db: Db,
  ctx: Ctx,
  input: {
    organisationalUnitId: string;
    personId: string;
    roleInUnit?: string;
    effectiveFrom: string;
  },
) {
  
    return twigga.insertParticipationTwigga(ctx, input);
}

export async function endParticipation(
  db: Db,
  ctx: Ctx,
  participationId: string,
  effectiveTo: string,
) {
  
    await twigga.endParticipationTwigga(ctx, participationId, effectiveTo);
    return;
}

export async function insertParticipationRequest(
  db: Db,
  ctx: Ctx,
  organisationalUnitId: string,
  personId: string,
) {
  
    return twigga.insertParticipationRequestTwigga(
      ctx,
      organisationalUnitId,
      personId,
    );
}

export async function getParticipationRequestById(db: Db, ctx: Ctx, requestId: string) {
  
    const doc = await twigga.getParticipationRequestTwigga(ctx, requestId);
    return doc ? twigga.requestRowFromDoc(doc) : null;
}

export async function listParticipationRequests(
  db: Db,
  ctx: Ctx,
  options: { status: string; organisationalUnitId?: string; limit: number },
) {
  
    return twigga.listParticipationRequestsTwigga(ctx, options);
}

export async function listParticipationRequestsForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  options: { status?: string; limit: number },
) {
  
    return twigga.listParticipationRequestsForPersonTwigga(
      ctx,
      personId,
      options,
    );
}

export async function decideParticipationRequest(
  db: Db,
  ctx: Ctx,
  requestId: string,
  decision: 'approved' | 'rejected',
) {
  
    await twigga.decideParticipationRequestTwigga(ctx, requestId, decision);
    return;
}
