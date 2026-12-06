import { and, desc, eq, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { memberPrivateOfferingNotes } from './db-schema';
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
  return db
    .select()
    .from(memberPrivateOfferingNotes)
    .where(
      and(
        eq(memberPrivateOfferingNotes.churchId, ctx.churchId),
        eq(memberPrivateOfferingNotes.personId, personId),
        isNull(memberPrivateOfferingNotes.deletedAt),
      ),
    )
    .orderBy(
      desc(memberPrivateOfferingNotes.serviceDate),
      desc(memberPrivateOfferingNotes.createdAt),
    )
    .limit(limit);
}

export async function getPrivateNoteForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(memberPrivateOfferingNotes)
    .where(
      and(
        eq(memberPrivateOfferingNotes.id, id),
        eq(memberPrivateOfferingNotes.churchId, ctx.churchId),
        eq(memberPrivateOfferingNotes.personId, personId),
        isNull(memberPrivateOfferingNotes.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function insertPrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreatePrivateOfferingNoteBody,
) {
  const id = newId();
  await db.insert(memberPrivateOfferingNotes).values({
    id,
    churchId: ctx.churchId,
    personId,
    serviceDate: body.serviceDate,
    serviceLabel: body.serviceLabel ?? null,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    note: body.note ?? null,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function updatePrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
  body: UpdatePrivateOfferingNoteBody,
) {
  const patch: Record<string, unknown> = {
    updatedAt: new Date(),
    updatedBy: ctx.actor.userAccountId,
  };
  if (body.serviceDate !== undefined) patch.serviceDate = body.serviceDate;
  if (body.serviceLabel !== undefined) patch.serviceLabel = body.serviceLabel;
  if (body.amountMinor !== undefined) patch.amountMinor = body.amountMinor;
  if (body.currency !== undefined) patch.currency = body.currency;
  if (body.note !== undefined) patch.note = body.note;

  await db
    .update(memberPrivateOfferingNotes)
    .set(patch)
    .where(
      and(
        eq(memberPrivateOfferingNotes.id, id),
        eq(memberPrivateOfferingNotes.churchId, ctx.churchId),
        eq(memberPrivateOfferingNotes.personId, personId),
        isNull(memberPrivateOfferingNotes.deletedAt),
      ),
    );
}

export async function softDeletePrivateNote(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  await db
    .update(memberPrivateOfferingNotes)
    .set({
      deletedAt: new Date(),
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(memberPrivateOfferingNotes.id, id),
        eq(memberPrivateOfferingNotes.churchId, ctx.churchId),
        eq(memberPrivateOfferingNotes.personId, personId),
        isNull(memberPrivateOfferingNotes.deletedAt),
      ),
    );
}
