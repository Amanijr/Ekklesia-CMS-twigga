import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import {
  churchMediaContentUrl,
  readCoverMediaId,
  readLogoMediaId,
} from '@/modules/churches/constants';
import * as churchRepo from '@/modules/churches/repository';
import { resolveChurchSettings } from '@/modules/churches/settings-schema';
import { getMyMembership } from '@/modules/membership';
import { listOrganisationalUnits } from '@/modules/organisation';
import { listMyAffiliations } from '@/modules/people';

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
 * Full Member My Church payload — About, Services, Ministries, Contact.
 * Tenant-scoped via Ctx; never accepts a church ID from the client.
 */
export async function getMemberChurchProfile(ctx: Ctx) {
  if (!ctx.churchId) throw notFound();

  const db = getDb();
  const churchRow = await churchRepo.getChurchById(db, ctx.churchId);
  if (!churchRow) throw notFound();

  const settingsRow = await churchRepo.getChurchSettings(db, ctx);
  const raw =
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const config = resolveChurchSettings(raw);
  const logoMediaId = readLogoMediaId(raw);
  const coverMediaId = readCoverMediaId(raw);

  let membership: {
    status: string;
    membershipType: string;
    effectiveFrom: string;
  } | null = null;
  try {
    const m = await getMyMembership(ctx);
    membership = {
      status: m.status,
      membershipType: m.membershipType,
      effectiveFrom: m.effectiveFrom,
    };
  } catch {
    membership = null;
  }

  const membershipOk =
    membership == null ||
    membership.status === 'active' ||
    membership.status === 'visitor';

  let affiliations: Array<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }> = [];
  try {
    const listed = await listMyAffiliations(ctx);
    affiliations = listed.data.map((a) => ({
      organisationalUnitId: a.organisationalUnitId,
      name: a.name,
      roleInUnit: a.roleInUnit,
    }));
  } catch {
    affiliations = [];
  }
  const affiliationByUnit = new Map(
    affiliations.map((a) => [a.organisationalUnitId, a]),
  );

  let ministries: Array<{
    id: string;
    name: string;
    kind: string;
    description: string | null;
    participationStatus: 'member' | 'none';
    roleInUnit: string | null;
  }> = [];
  if (membershipOk) {
    try {
      const units = await listOrganisationalUnits(ctx, {
        status: 'active',
        limit: 100,
      });
      ministries = units.data
        .filter((u) => u.kind === 'ministry' || u.kind === 'life_group')
        .map((u) => {
          const mine = affiliationByUnit.get(u.id);
          return {
            id: u.id,
            name: u.name,
            kind: u.kind,
            description: u.description ?? null,
            participationStatus: mine ? ('member' as const) : ('none' as const),
            roleInUnit: mine?.roleInUnit ?? null,
          };
        });
    } catch {
      ministries = [];
    }
  }

  return {
    membership,
    church: {
      id: churchRow.id,
      name: churchRow.name,
      shortName: churchRow.shortName ?? null,
      displayName: churchRow.displayName ?? null,
      timezone: churchRow.timezone,
      defaultLocale: churchRow.defaultLocale,
      logoMediaId,
      logoUrl: churchMediaContentUrl(logoMediaId),
      coverMediaId,
      coverUrl:
        churchMediaContentUrl(coverMediaId) ?? '/brand/imagery/hero-church.jpg',
      hasCustomCover: Boolean(coverMediaId),
    },
    about: {
      description: config.identity.description,
      category: config.identity.category,
      motto: config.identity.motto,
      secondaryMotto: config.identity.secondaryMotto,
      vision: config.identity.vision,
      mission: config.identity.mission,
      mandate: config.identity.mandate,
      coreValues: config.identity.coreValues,
      history: config.identity.history,
    },
    services: membershipOk ? config.serviceSchedules : [],
    ministries,
    myMinistries: affiliations,
    contact: {
      primaryContactName: config.contact.primaryContactName,
      email: config.contact.email,
      phone: config.contact.phone,
      website: config.presence.website,
      addressSummary: formatChurchAddress(config.location),
      location: config.location,
      socials: {
        facebook: config.presence.facebook,
        instagram: config.presence.instagram,
        youtube: config.presence.youtube,
        twitter: config.presence.twitter,
        telegram: config.presence.telegram,
        tiktok: config.presence.tiktok,
      },
    },
    access: {
      canViewDetails: membershipOk,
      reason:
        membership?.status === 'inactive'
          ? 'membership_inactive'
          : membership == null
            ? 'no_membership'
            : null,
    },
  };
}
