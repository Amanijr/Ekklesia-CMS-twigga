import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { newId } from '@/platform/db/ids';
import { notFound, validationFailed } from '@/platform/errors';
import { assertCanReadChurch, assertCanUpdateChurch } from '@/modules/churches/policies';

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

function mapVenue(row: {
  id: string;
  name: string;
  addressLine: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}) {
  return {
    id: row.id,
    name: row.name,
    addressLine: row.addressLine,
    notes: row.notes,
    isActive: row.isActive,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : new Date(row.updatedAt).toISOString(),
  };
}

export async function listChurchVenues(
  ctx: Ctx,
  opts: { activeOnly?: boolean } = {},
) {
  assertCanReadChurch(ctx);
  const { listVenuesTwigga } = await import('./leftovers-twigga');
  return { data: await listVenuesTwigga(ctx, opts.activeOnly) };
}

export async function createChurchVenue(ctx: Ctx, body: CreateVenueBody) {
  assertCanUpdateChurch(ctx);
  
    const tw = await import('./leftovers-twigga');
    const name = body.name.trim();
    const dup = await tw.findVenueByNameTwigga(ctx, name);
    if (dup) {
      throw validationFailed([
        { field: 'name', code: 'duplicate', message: 'A venue with this name already exists' },
      ]);
    }
    const id = newId();
    const now = new Date().toISOString();
    await tw.saveVenueTwigga(ctx, {
      id,
      churchId: ctx.churchId,
      name,
      addressLine: body.addressLine ?? null,
      notes: body.notes ?? null,
      isActive: body.isActive ?? true,
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    });
    const row = await tw.getVenueTwigga(ctx, id);
    return mapVenue(row!);
}

export async function updateChurchVenue(
  ctx: Ctx,
  id: string,
  body: UpdateVenueBody,
) {
  assertCanUpdateChurch(ctx);
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.getVenueTwigga(ctx, id);
    if (!existing) throw notFound();
    if (body.name != null) {
      const dup = await tw.findVenueByNameTwigga(ctx, body.name.trim(), id);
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
    const next = {
      id: existing.id,
      churchId: existing.churchId,
      name: body.name !== undefined ? body.name.trim() : existing.name,
      addressLine:
        body.addressLine !== undefined ? body.addressLine : existing.addressLine,
      notes: body.notes !== undefined ? body.notes : existing.notes,
      isActive: body.isActive !== undefined ? body.isActive : existing.isActive,
      createdAt: existing.createdAt.toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: existing.createdBy,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    };
    await tw.saveVenueTwigga(ctx, next);
    const row = await tw.getVenueTwigga(ctx, id);
    return mapVenue(row!);
}

export async function getActiveVenueOrThrow(ctx: Ctx, venueId: string) {
  
    const { getVenueTwigga } = await import('./leftovers-twigga');
    const row = await getVenueTwigga(ctx, venueId);
    if (!row || !row.isActive) {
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
