import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import type { UpdateChurchBody } from './schemas';
import * as twigga from './repository-twigga';

export async function getChurchById(_db: Db, churchId: string) {
  return twigga.getChurchByIdTwigga(churchId);
}

export async function isSlugTaken(
  _db: Db,
  slug: string,
  exceptChurchId: string,
): Promise<boolean> {
  return twigga.isSlugTakenTwigga(slug, exceptChurchId);
}

export async function updateChurch(
  _db: Db,
  ctx: Ctx,
  body: UpdateChurchBody,
) {
  await twigga.updateChurchTwigga(ctx, body);
}

export async function getChurchSettings(_db: Db, ctx: Ctx) {
  return twigga.getChurchSettingsTwigga(ctx);
}

export async function upsertChurchSettings(
  _db: Db,
  ctx: Ctx,
  nextSettings: Record<string, unknown>,
) {
  return twigga.upsertChurchSettingsTwigga(ctx, nextSettings);
}
