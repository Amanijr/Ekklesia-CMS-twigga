import type { Ctx } from '@/platform/auth';
import { writeAudit } from '@/platform/audit';
import { getDb } from '@/platform/db/client';
import { getChurchSettings } from '@/modules/churches/repository';
import { getMembershipForPerson } from '@/modules/membership/repository';
import { notFound, validationFailed } from '@/platform/errors';
import { getChurchById } from '@/modules/churches/repository';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { getMyProfile } from './service';
import * as repo from './repository';

/**
 * Load onboarding context for the authenticated member in the active church.
 */
export async function getOnboardingState(ctx: Ctx) {
  const db = getDb();
  const personId = await repo.findPersonIdForUser(db, ctx);
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account for the active church.',
      },
    ]);
  }

  let orgUser:
    | {
        id: string;
        status: string;
        onboardingCompletedAt: Date | null;
      }
    | undefined;

  const { findOrganisationUserTwigga } = await import(
      './organisation-users-twigga'
    );
    const found = await findOrganisationUserTwigga(
      ctx.churchId,
      ctx.actor.userAccountId,
    );
    if (found) {
      orgUser = {
        id: found.id,
        status: found.status,
        onboardingCompletedAt: found.onboardingCompletedAt
          ? new Date(found.onboardingCompletedAt)
          : null,
      };
    }

  if (!orgUser) throw notFound();

  const profile = await getMyProfile(ctx);
  const church = await getChurchById(db, ctx.churchId);
  let settingsRaw: Record<string, unknown> = {};
  const settingsRow = await getChurchSettings(db, ctx);
    settingsRaw =
      (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const logoMediaId = readLogoMediaId(settingsRaw);

  let membership:
    | {
        id: string;
        status: string;
        membershipType: string;
        effectiveFrom: string;
      }
    | undefined;
  const row = await getMembershipForPerson(db, ctx, personId);
    if (row) {
      membership = {
        id: row.id,
        status: row.status,
        membershipType: row.membershipType,
        effectiveFrom: row.effectiveFrom,
      };
    }

  return {
    completed: Boolean(orgUser.onboardingCompletedAt),
    completedAt: orgUser.onboardingCompletedAt?.toISOString() ?? null,
    profile,
    church: church
      ? {
          id: church.id,
          name: church.name,
          slug: church.slug,
          logoMediaId,
          logoUrl: churchLogoContentUrl(logoMediaId),
        }
      : null,
    membership: membership
      ? {
          id: membership.id,
          status: membership.status,
          membershipType: membership.membershipType,
          effectiveFrom: membership.effectiveFrom,
        }
      : null,
    organisationUserStatus: orgUser.status,
  };
}

/** Persist onboarding completion for the active church membership link. */
export async function completeOnboarding(ctx: Ctx) {
  const db = getDb();
  let orgUser:
    | { id: string; onboardingCompletedAt: Date | string | null }
    | undefined;
  const { findOrganisationUserTwigga } = await import(
      './organisation-users-twigga'
    );
    const found = await findOrganisationUserTwigga(
      ctx.churchId,
      ctx.actor.userAccountId,
      { activeOnly: true },
    );
    if (found) {
      orgUser = {
        id: found.id,
        onboardingCompletedAt: found.onboardingCompletedAt,
      };
    }

  if (!orgUser) throw notFound();

  if (!orgUser.onboardingCompletedAt) {
    const { completeOrganisationUserOnboardingTwigga } = await import(
        './organisation-users-twigga'
      );
      await completeOrganisationUserOnboardingTwigga(
        ctx.churchId,
        orgUser.id,
        ctx.actor.userAccountId,
      );

    await writeAudit(db, ctx, {
      action: 'people.onboarding.completed',
      entityType: 'organisation_user',
      entityId: orgUser.id,
      metadata: {},
    });
  }

  return getOnboardingState(ctx);
}
