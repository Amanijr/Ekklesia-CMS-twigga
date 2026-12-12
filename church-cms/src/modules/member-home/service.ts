import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import {
  churchLogoContentUrl,
  churchMediaContentUrl,
  readCoverMediaId,
  readLogoMediaId,
} from '@/modules/churches/constants';
import * as churchRepo from '@/modules/churches/repository';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { listEvents } from '@/modules/events';
import { getMyMembership } from '@/modules/membership';
import { countMyUnreadAnnouncements } from '@/modules/messaging';
import { getMyProfile, listMyAffiliations } from '@/modules/people';
import { listMemberFeed } from './feed';
import {
  selectNextService,
  type NextServiceCandidate,
} from './select-next-service';

function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function firstName(displayName: string): string {
  const first = displayName.trim().split(/\s+/u)[0];
  return first && first.length >= 2 ? first : displayName;
}

function photoUrl(mediaId: string | null | undefined): string | null {
  return mediaId ? `/api/v1/media/${mediaId}/content` : null;
}

function formatChurchAddress(location: {
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  postalCode: string | null;
}): string | null {
  const parts = [
    location.addressLine1,
    location.addressLine2,
    [location.city, location.region].filter(Boolean).join(', ') || null,
    location.postalCode,
    location.country,
  ].filter((p): p is string => Boolean(p && p.trim()));
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Aggregated member home payload — tenant-scoped via Ctx; never accepts
 * member/church IDs from the client.
 */
export async function getMemberHomeDashboard(ctx: Ctx) {
  if (!ctx.churchId) throw notFound();

  const db = getDb();

  const [churchRow, settingsRow] = await Promise.all([
    churchRepo.getChurchById(db, ctx.churchId),
    churchRepo.getChurchSettings(db, ctx),
  ]);
  const rawSettings =
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const config = resolveChurchSettings(rawSettings);
  const logoMediaId = readLogoMediaId(rawSettings);
  const coverMediaId = readCoverMediaId(rawSettings);

  const church = churchRow
    ? {
        id: churchRow.id,
        name: churchRow.name,
        shortName: churchRow.shortName ?? null,
        displayName: churchRow.displayName ?? null,
        timezone: churchRow.timezone,
        defaultLocale: churchRow.defaultLocale,
        logoMediaId,
        logoUrl: churchLogoContentUrl(logoMediaId),
        coverMediaId,
        coverUrl:
          churchMediaContentUrl(coverMediaId) ?? '/brand/imagery/hero-church.jpg',
        hasCustomCover: Boolean(coverMediaId),
        description: config.identity.description,
        motto: config.identity.motto,
        vision: config.identity.vision,
        mission: config.identity.mission,
        contactEmail: config.contact.email,
        contactPhone: config.contact.phone,
        website: config.presence.website || null,
        addressSummary: formatChurchAddress(config.location),
        location: config.location,
      }
    : null;

  const [profileResult, membershipResult, affiliationsResult, eventsResult, feedResult, unreadResult] =
    await Promise.allSettled([
      getMyProfile(ctx),
      getMyMembership(ctx),
      listMyAffiliations(ctx),
      listEvents(ctx, { from: todayIso(), limit: 30 }),
      listMemberFeed(ctx, { limit: 4 }),
      countMyUnreadAnnouncements(ctx),
    ]);

  let member: {
    personId: string;
    displayName: string;
    firstName: string;
    photoMediaId: string | null;
    photoUrl: string | null;
  } | null = null;
  try {
    if (profileResult.status !== 'fulfilled') throw profileResult.reason;
    const person = profileResult.value;
    const photoMediaId = person.photoMediaId ?? null;
    member = {
      personId: person.id,
      displayName: person.displayName,
      firstName: firstName(person.displayName),
      photoMediaId,
      photoUrl: photoUrl(photoMediaId),
    };
  } catch {
    member = null;
  }

  let membership: {
    status: string;
    membershipType: string;
    effectiveFrom: string;
  } | null = null;
  try {
    if (membershipResult.status !== 'fulfilled') throw membershipResult.reason;
    const m = membershipResult.value;
    membership = {
      status: m.status,
      membershipType: m.membershipType,
      effectiveFrom: m.effectiveFrom,
    };
  } catch {
    membership = null;
  }

  let affiliations: Array<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }> = [];
  try {
    if (affiliationsResult.status !== 'fulfilled') throw affiliationsResult.reason;
    const listed = affiliationsResult.value;
    affiliations = listed.data.map((a) => ({
      organisationalUnitId: a.organisationalUnitId,
      name: a.name,
      roleInUnit: a.roleInUnit,
    }));
  } catch {
    affiliations = [];
  }

  let nextService: (NextServiceCandidate & { venueLabel: string | null }) | null =
    null;
  try {
    if (eventsResult.status !== 'fulfilled') throw eventsResult.reason;
    const events = eventsResult.value;
    const candidates: NextServiceCandidate[] = events.data.map((e) => ({
      id: e.id,
      title: e.title,
      serviceDate: e.serviceDate,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      status: e.status,
      eventTypeCode: e.eventTypeCode ?? null,
      eventTypeName: e.eventTypeName ?? null,
      posterMediaId: e.posterMediaId ?? null,
      posterUrl: e.posterUrl ?? null,
      description: e.description ?? null,
      location: e.location ?? null,
      organisationalUnitId: e.organisationalUnitId ?? null,
    }));
    const picked = selectNextService(candidates);
    if (picked) {
      nextService = {
        ...picked,
        venueLabel:
          picked.location?.trim() ||
          church?.addressSummary ||
          church?.name ||
          null,
      };
    }
  } catch {
    nextService = null;
  }

  let feed: Awaited<ReturnType<typeof listMemberFeed>> = {
    items: [],
    nextCursor: null,
  };
  try {
    // Short first page — Home lazy-loads the rest via /api/v1/member/feed.
    if (feedResult.status !== 'fulfilled') throw feedResult.reason;
    feed = feedResult.value;
  } catch {
    feed = { items: [], nextCursor: null };
  }

  /** @deprecated Prefer `feed` — kept for older clients during Phase 5. */
  const announcements = feed.items
    .filter((i) => i.source === 'announcement')
    .slice(0, 5)
    .map((i) => ({
      id: i.sourceId,
      title: i.title,
      body: i.bodyPreview ?? '',
      publishedAt: i.publishedAt,
    }));

  let unreadNotificationCount = 0;
  try {
    if (unreadResult.status !== 'fulfilled') throw unreadResult.reason;
    unreadNotificationCount = unreadResult.value;
  } catch {
    unreadNotificationCount = 0;
  }

  const membershipOk =
    membership == null ||
    membership.status === 'active' ||
    membership.status === 'visitor';

  return {
    member,
    church,
    membership,
    affiliations: membershipOk ? affiliations : [],
    nextService: membershipOk ? nextService : null,
    feed: membershipOk ? feed : { items: [], nextCursor: null },
    announcements: membershipOk ? announcements : [],
    unreadNotificationCount: membershipOk ? unreadNotificationCount : 0,
    shortcuts: {
      myChurch: Boolean(church),
      ministries: membershipOk,
      events: membershipOk,
      myActivity: Boolean(member) && membershipOk,
    },
  };
}
