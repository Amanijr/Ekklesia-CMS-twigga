import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { notFound, validationFailed } from '@/platform/errors';
import { assertCanReadChurch, assertCanUpdateChurch } from '@/modules/churches/policies';
import { churchVenues } from './db-schema';

export const createVenueBodySchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    addressLine: z.string().trim().max(500).optional(),
    notes: z.string().trim().max(2000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export type CreateVenueBody = z.infer<typeof createVenueBodySchema>;

export const updateVenueBodySchema = createVenueBodySchema
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });
export type UpdateVenueBody = z.infer<typeof updateVenueBodySchema>;

function mapVenue(row: typeof churchVenues.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    addressLine: row.addressLine,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listChurchVenues(
  ctx: Ctx,
  opts: { activeOnly?: boolean } = {},
) {
  assertCanReadChurch(ctx);
  const db = getDb();
  const conditions = [
    eq(churchVenues.churchId, ctx.churchId),
    isNull(churchVenues.deletedAt),
  ];
  if (opts.activeOnly) {
    conditions.push(eq(churchVenues.isActive, true));
  }
  const rows = await db
    .select()
    .from(churchVenues)
    .where(and(...conditions))
    .orderBy(asc(churchVenues.name));
  return { data: rows.map(mapVenue) };
}

export async function createChurchVenue(ctx: Ctx, body: CreateVenueBody) {
  assertCanUpdateChurch(ctx);
  const db = getDb();
  const name = body.name.trim();
  const [dup] = await db
    .select({ id: churchVenues.id })
    .from(churchVenues)
    .where(
      and(
        eq(churchVenues.churchId, ctx.churchId),
        isNull(churchVenues.deletedAt),
        sql`lower(${churchVenues.name}) = lower(${name})`,
      ),
    )
    .limit(1);
  if (dup) {
    throw validationFailed([
      { field: 'name', code: 'duplicate', message: 'A venue with this name already exists' },
    ]);
  }
  const id = newId();
  await db.insert(churchVenues).values({
    id,
    churchId: ctx.churchId,
    name,
    addressLine: body.addressLine,
    notes: body.notes,
    isActive: body.isActive ?? true,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  const [row] = await db
    .select()
    .from(churchVenues)
    .where(eq(churchVenues.id, id))
    .limit(1);
  return mapVenue(row!);
}

export async function updateChurchVenue(
  ctx: Ctx,
  id: string,
  body: UpdateVenueBody,
) {
  assertCanUpdateChurch(ctx);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(churchVenues)
    .where(
      and(
        eq(churchVenues.id, id),
        eq(churchVenues.churchId, ctx.churchId),
        isNull(churchVenues.deletedAt),
      ),
    )
    .limit(1);
  if (!existing) throw notFound();

  if (body.name != null) {
    const name = body.name.trim();
    const [dup] = await db
      .select({ id: churchVenues.id })
      .from(churchVenues)
      .where(
        and(
          eq(churchVenues.churchId, ctx.churchId),
          isNull(churchVenues.deletedAt),
          sql`lower(${churchVenues.name}) = lower(${name})`,
          sql`${churchVenues.id} <> ${id}`,
        ),
      )
      .limit(1);
    if (dup) {
      throw validationFailed([
        {
          field: 'name',
          code: 'duplicate',
          message: 'A venue with this name already exists',
        },
      ]);
    }
  }

  await db
    .update(churchVenues)
    .set({
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(body.addressLine !== undefined ? { addressLine: body.addressLine } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(churchVenues.id, id));

  const [row] = await db
    .select()
    .from(churchVenues)
    .where(eq(churchVenues.id, id))
    .limit(1);
  return mapVenue(row!);
}

export async function getActiveVenueOrThrow(ctx: Ctx, venueId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(churchVenues)
    .where(
      and(
        eq(churchVenues.id, venueId),
        eq(churchVenues.churchId, ctx.churchId),
        eq(churchVenues.isActive, true),
        isNull(churchVenues.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw validationFailed([
      {
        field: 'venueId',
        code: 'invalid',
        message: 'Venue not found or inactive',
      },
    ]);
  }
  return row;
}
