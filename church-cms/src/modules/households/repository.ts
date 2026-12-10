import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';

export async function listHouseholdsForChurch(
  db: Db,
  ctx: Ctx,
  options: { q?: string; limit: number; cursor?: string },
) {
  
    return twigga.listHouseholdsTwigga(ctx, options);
}

export async function getHouseholdById(db: Db, ctx: Ctx, householdId: string) {
  
    const doc = await twigga.getHouseholdTwigga(ctx, householdId);
    return doc ? twigga.householdRowFromDoc(doc) : null;
}

export async function listMembers(db: Db, householdId: string, ctx?: Ctx) {
  
    if (!ctx) return [];
    const doc = await twigga.getHouseholdTwigga(ctx, householdId);
    return doc ? twigga.listMembersFromDoc(doc) : [];
}

export async function listChildren(db: Db, householdId: string, ctx?: Ctx) {
  
    if (!ctx) return [];
    const doc = await twigga.getHouseholdTwigga(ctx, householdId);
    return doc ? twigga.listChildrenFromDoc(doc) : [];
}

export async function insertHousehold(
  db: Db,
  ctx: Ctx,
  input: {
    label: string;
    sharedAddress?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
  },
) {
  
    return twigga.insertHouseholdTwigga(ctx, input);
}

export async function insertHouseholdMember(
  db: Db,
  ctx: Ctx,
  householdId: string,
  input: { personId: string; relationship: string; isPrimaryContact?: boolean },
) {
  
    return twigga.insertHouseholdMemberTwigga(ctx, householdId, input);
}

export async function insertHouseholdChild(
  db: Db,
  ctx: Ctx,
  householdId: string,
  input: { name: string; age: number },
) {
  
    return twigga.insertHouseholdChildTwigga(ctx, householdId, input);
}

export async function updateHouseholdRow(
  db: Db,
  ctx: Ctx,
  householdId: string,
  patch: {
    label?: string;
    sharedAddress?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
  },
) {
  
    await twigga.updateHouseholdTwigga(ctx, householdId, patch);
    return;
}
