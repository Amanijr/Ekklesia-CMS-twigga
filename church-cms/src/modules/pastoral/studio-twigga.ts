import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  mapWithConcurrency,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';
import { getEventTwigga } from '@/modules/events/events-twigga';
import { getUnitTwigga } from '@/modules/organisation/units-twigga';
import { getVenueTwigga } from './leftovers-twigga';
import { getChurchByIdTwigga } from '@/modules/churches/repository-twigga';
import { getMediaAssetTwigga } from '@/modules/media/repository-twigga';
import {
  getPastoralContentTwigga,
  translationRowsFromDoc,
} from './repository-twigga';

export async function eventExistsTwigga(ctx: Ctx, eventId: string) {
  return Boolean(await getEventTwigga(ctx, eventId));
}

export async function unitsExistTwigga(ctx: Ctx, unitIds: string[]) {
  const units = await mapWithConcurrency(unitIds, (id) =>
    getUnitTwigga(ctx, id),
  );
  return units.every(Boolean);
}

export async function unitExistsTwigga(ctx: Ctx, unitId: string) {
  return Boolean(await getUnitTwigga(ctx, unitId));
}

export async function personLeadsUnitTwigga(
  ctx: Ctx,
  personId: string,
  unitId: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'appointments'),
    { limit: 500 },
  );
  return rows.some((r) => {
    const f = r.fields;
    return (
      !f.deletedAt &&
      String(f.churchId) === ctx.churchId &&
      String(f.personId) === personId &&
      String(f.organisationalUnitId) === unitId &&
      String(f.status) === 'active'
    );
  });
}

export async function estimatePastoralReachTwigga(
  ctx: Ctx,
  audiences: Array<{
    audienceType: string;
    organisationalUnitId: string | null;
  }>,
) {
  const allMembers =
    audiences.length === 0 ||
    audiences.some((a) => a.audienceType === 'all_members');

  if (allMembers) {
    const rows = await twiggaQueryDocuments(
      churchCollection(ctx.churchId, 'memberships'),
      { limit: 500 },
    );
    const people = new Set<string>();
    for (const row of rows) {
      const f = row.fields;
      if (f.deletedAt) continue;
      if (String(f.churchId) !== ctx.churchId) continue;
      if (String(f.status) !== 'active') continue;
      if (typeof f.personId === 'string') people.add(f.personId);
    }
    return people.size;
  }

  const unitIds = new Set(
    audiences
      .filter((a) => a.audienceType === 'organisational_unit')
      .map((a) => a.organisationalUnitId)
      .filter((id): id is string => Boolean(id)),
  );
  if (unitIds.size === 0) return 0;

  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'participations'),
    { limit: 500 },
  );
  const people = new Set<string>();
  for (const row of rows) {
    const f = row.fields;
    if (f.deletedAt) continue;
    if (String(f.churchId) !== ctx.churchId) continue;
    if (String(f.status) !== 'active') continue;
    if (!unitIds.has(String(f.organisationalUnitId))) continue;
    if (typeof f.personId === 'string') people.add(f.personId);
  }
  return people.size;
}

export async function loadPreviewNamesTwigga(
  ctx: Ctx,
  input: {
    authoringUnitId: string | null;
    eventId: string | null;
    venueId: string | null;
    tagUnitIds: string[];
  },
) {
  const [church, authoring, event, venue, tagUnits] = await Promise.all([
    getChurchByIdTwigga(ctx.churchId),
    input.authoringUnitId
      ? getUnitTwigga(ctx, input.authoringUnitId)
      : Promise.resolve(null),
    input.eventId ? getEventTwigga(ctx, input.eventId) : Promise.resolve(null),
    input.venueId ? getVenueTwigga(ctx, input.venueId) : Promise.resolve(null),
    mapWithConcurrency(input.tagUnitIds, (id) => getUnitTwigga(ctx, id)),
  ]);
  const tagNames = new Map<string, string>();
  input.tagUnitIds.forEach((id, i) => {
    const unit = tagUnits[i];
    if (unit) tagNames.set(id, unit.name);
  });
  return {
    churchName: church?.name ?? null,
    authoringUnitName: authoring?.name ?? null,
    event: event
      ? { id: event.id, title: event.title, href: `/events/${event.id}` }
      : null,
    venue: venue
      ? { id: venue.id, name: venue.name, addressLine: venue.addressLine }
      : null,
    tagNames,
  };
}

export async function mediaWidthsTwigga(ctx: Ctx, assetIds: string[]) {
  const map = new Map<string, number | null>();
  const assets = await mapWithConcurrency(assetIds, (id) =>
    getMediaAssetTwigga(ctx, id),
  );
  for (const asset of assets) {
    if (!asset) continue;
    map.set(asset.id, asset.widthPx);
  }
  return map;
}

export async function hasSwahiliTranslationTwigga(
  ctx: Ctx,
  contentId: string,
) {
  const doc = await getPastoralContentTwigga(ctx, contentId);
  if (!doc) return false;
  return translationRowsFromDoc(doc).some((t) => t.language === 'sw');
}
