import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  mapWithConcurrency,
  twiggaGetDocument,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';
import {
  getChurchByIdTwigga,
  getChurchSettingsTwigga,
} from '@/modules/churches/repository-twigga';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';

async function docs(ctx: Ctx, collection: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map(
      (r): Record<string, unknown> & { id: string } => ({
        ...r.fields,
        id: String(r.fields.id ?? r.id),
      }),
    )
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

async function churchBrand(ctx: Ctx) {
  const [church, settings] = await Promise.all([
    getChurchByIdTwigga(ctx.churchId),
    getChurchSettingsTwigga(ctx),
  ]);
  return {
    churchName: church?.name ?? null,
    churchLogoUrl: churchLogoContentUrl(
      readLogoMediaId(
        (settings?.settings as Record<string, unknown> | undefined) ?? {},
      ),
    ),
  };
}

export async function loadPastoralEnrichmentTwigga(
  ctx: Ctx,
  contentIds: string[],
  personId: string,
  rows: Array<{
    id: string;
    authoringUnitId: string | null;
    eventId: string | null;
    venueId: string | null;
  }>,
  tagUnitIds: string[],
) {
  const empty = {
    reactionRows: [] as Array<{ contentId: string; total: number }>,
    commentRows: [] as Array<{ contentId: string; total: number }>,
    mineRows: [] as Array<{ contentId: string; reactionCode: string }>,
    bookmarkRows: [] as Array<{ contentId: string }>,
    unitRows: [] as Array<{ id: string; name: string }>,
    eventRows: [] as Array<{ id: string; title: string }>,
    venueRows: [] as Array<{
      id: string;
      name: string;
      addressLine: string | null;
    }>,
    ...(await churchBrand(ctx)),
  };
  if (contentIds.length === 0) return empty;

  const wanted = new Set(contentIds);
  const [brand, reactions, comments, bookmarks, units, events, venues] =
    await Promise.all([
      churchBrand(ctx),
      docs(ctx, 'pastoral_content_reactions'),
      docs(ctx, 'pastoral_content_comments'),
      docs(ctx, 'member_spiritual_bookmarks'),
      docs(ctx, 'organisational_units'),
      docs(ctx, 'events'),
      docs(ctx, 'church_venues'),
    ]);

  const reactionTotals = new Map<string, number>();
  const mineRows: Array<{ contentId: string; reactionCode: string }> = [];
  for (const row of reactions) {
    const contentId = String(row.contentId);
    if (!wanted.has(contentId)) continue;
    reactionTotals.set(contentId, (reactionTotals.get(contentId) ?? 0) + 1);
    if (String(row.personId) === personId) {
      mineRows.push({
        contentId,
        reactionCode: String(row.reactionCode ?? ''),
      });
    }
  }

  const commentTotals = new Map<string, number>();
  for (const row of comments) {
    const contentId = String(row.contentId);
    if (!wanted.has(contentId) || row.status !== 'visible') continue;
    commentTotals.set(contentId, (commentTotals.get(contentId) ?? 0) + 1);
  }

  const bookmarkRows = bookmarks
    .filter(
      (row) =>
        String(row.personId) === personId && wanted.has(String(row.contentId)),
    )
    .map((row) => ({ contentId: String(row.contentId) }));

  const unitIds = new Set([
    ...rows
      .map((r) => r.authoringUnitId)
      .filter((id): id is string => Boolean(id)),
    ...tagUnitIds,
  ]);
  const eventIds = new Set(
    rows.map((r) => r.eventId).filter((id): id is string => Boolean(id)),
  );
  const venueIds = new Set(
    rows.map((r) => r.venueId).filter((id): id is string => Boolean(id)),
  );

  return {
    reactionRows: [...reactionTotals.entries()].map(([contentId, total]) => ({
      contentId,
      total,
    })),
    commentRows: [...commentTotals.entries()].map(([contentId, total]) => ({
      contentId,
      total,
    })),
    mineRows,
    bookmarkRows,
    unitRows: units
      .filter((u) => unitIds.has(String(u.id)))
      .map((u) => ({ id: String(u.id), name: String(u.name ?? '') })),
    eventRows: events
      .filter((e) => eventIds.has(String(e.id)))
      .map((e) => ({ id: String(e.id), title: String(e.title ?? '') })),
    venueRows: venues
      .filter((v) => venueIds.has(String(v.id)))
      .map((v) => ({
        id: String(v.id),
        name: String(v.name ?? ''),
        addressLine: typeof v.addressLine === 'string' ? v.addressLine : null,
      })),
    ...brand,
  };
}

export async function loadPersonDisplayNamesTwigga(
  ctx: Ctx,
  personIds: string[],
) {
  const unique = [...new Set(personIds.filter(Boolean))];
  const rows = await mapWithConcurrency(unique, (personId) =>
    twiggaGetDocument(churchCollection(ctx.churchId, 'people'), personId),
  );
  const nameById = new Map<string, string>();
  unique.forEach((personId, i) => {
    const fields = rows[i];
    if (!fields || fields.deletedAt) return;
    if (String(fields.churchId) !== ctx.churchId) return;
    if (typeof fields.displayName === 'string') {
      nameById.set(personId, fields.displayName);
    }
  });
  return nameById;
}
