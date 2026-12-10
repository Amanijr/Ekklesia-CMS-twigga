import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';
import type {
  CreatePrivateOfferingNoteBody,
  UpdatePrivateOfferingNoteBody,
} from './schemas';

export async function listPrivateNotesForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  
    return twigga.listPrivateNotesForPersonTwigga(ctx, personId, limit);
}

export async function getPrivateNoteForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  
    return twigga.getPrivateNoteForPersonTwigga(ctx, personId, id);
}

export async function insertPrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreatePrivateOfferingNoteBody,
) {
  
    return twigga.insertPrivateNoteTwigga(ctx, personId, body);
}

export async function updatePrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
  body: UpdatePrivateOfferingNoteBody,
) {
  
    return twigga.updatePrivateNoteTwigga(ctx, personId, id, body);
}

export async function softDeletePrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  
    return twigga.softDeletePrivateNoteTwigga(ctx, personId, id);
}
