import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';

export interface InsertPersonInput {
  displayName: string;
  fullName?: string;
  dateOfBirth?: string;
  preferredLocale?: string;
  directoryOptIn?: boolean;
  phoneE164?: string;
  email?: string;
}

/**
 * List people visible in the active church via membership join.
 * church_id always from Ctx.
 */
export async function listPeopleForChurch(
  db: Db,
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  
    return twigga.listPeopleForChurchTwigga(ctx, options);
}

export async function getPersonInChurch(db: Db, ctx: Ctx, personId: string) {
  
    return twigga.getPersonInChurchTwigga(ctx, personId);
}

export async function findPersonIdForUser(db: Db, ctx: Ctx) {
  
    return twigga.findPersonIdForUserTwigga(ctx);
}

/**
 * Login account linked to this person in the active church (tenant-scoped).
 * Used for admin-assisted PIN reset.
 */
export async function findLoginAccountForPersonInChurch(
  db: Db,
  ctx: Ctx,
  personId: string,
) {
  
    return twigga.findLoginAccountForPersonInChurchTwigga(ctx, personId);
}

export async function listContactsForPerson(
  db: Db,
  personId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    return twigga.listContactsForPersonTwigga(ctx, personId);
}

export async function insertPerson(db: Db, ctx: Ctx, input: InsertPersonInput) {
  
    return twigga.insertPersonTwigga(ctx, input);
}

export async function updatePersonRow(
  db: Db,
  ctx: Ctx,
  personId: string,
  patch: {
    displayName?: string;
    fullName?: string | null;
    dateOfBirth?: string | null;
    preferredLocale?: string;
    directoryOptIn?: boolean;
    photoMediaId?: string | null;
  },
) {
  
    await twigga.updatePersonRowTwigga(ctx, personId, patch);
    return;
}

export async function findContactByChannelValue(
  db: Db,
  personId: string,
  channel: 'phone' | 'email',
  value: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return null;
    return twigga.findContactByChannelValueTwigga(
      ctx,
      personId,
      channel,
      value,
    );
}

export async function clearPrimaryForChannel(
  db: Db,
  ctx: Ctx,
  personId: string,
  channel: 'phone' | 'email',
  exceptId?: string,
) {
  
    await twigga.clearPrimaryForChannelTwigga(
      ctx,
      personId,
      channel,
      exceptId,
    );
    return;
}

export async function insertOrReviveContact(
  db: Db,
  ctx: Ctx,
  personId: string,
  input: { channel: 'phone' | 'email'; value: string; isPrimary: boolean },
) {
  
    return twigga.insertOrReviveContactTwigga(ctx, personId, input);
}

export async function upsertPrimaryContact(
  db: Db,
  ctx: Ctx,
  personId: string,
  channel: 'phone' | 'email',
  value: string | null,
) {
  
    await twigga.upsertPrimaryContactTwigga(ctx, personId, channel, value);
    return;
}

export async function listDirectoryOptIns(
  db: Db,
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  
    return twigga.listDirectoryOptInsTwigga(ctx, options);
}

export async function listActiveMinistriesForPerson(db: Db, ctx: Ctx, personId: string) {
  
    return twigga.listActiveMinistriesForPersonTwigga(ctx, personId);
}
