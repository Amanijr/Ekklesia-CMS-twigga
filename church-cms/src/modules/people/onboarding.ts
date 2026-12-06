import { and, eq, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { writeAudit } from '@/platform/audit';
import { getDb } from '@/platform/db/client';
import { notFound, validationFailed } from '@/platform/errors';
import { getChurchById } from '@/modules/churches/repository';
import {
  churchLogoContentUrl,
  readLogoMediaId,
} from '@/modules/churches/constants';
import { churchSettings } from '@/modules/churches/db-schema';
import { memberships } from '@/modules/membership/db-schema';
import { organisationUsers } from './db-schema';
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

  const [orgUser] = await db
    .select({
      id: organisationUsers.id,
      status: organisationUsers.status,
      onboardingCompletedAt: organisationUsers.onboardingCompletedAt,
    })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.churchId, ctx.churchId),
        eq(organisationUsers.userAccountId, ctx.actor.userAccountId),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);

  if (!orgUser) throw notFound();

  const profile = await getMyProfile(ctx);
  const church = await getChurchById(db, ctx.churchId);
  const [settingsRow] = await db
    .select({ settings: churchSettings.settings })
    .from(churchSettings)
    .where(
      and(
        eq(churchSettings.churchId, ctx.churchId),
        isNull(churchSettings.deletedAt),
      ),
    )
    .limit(1);
  const logoMediaId = readLogoMediaId(
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {},
  );

  const [membership] = await db
    .select({
      id: memberships.id,
      status: memberships.status,
      membershipType: memberships.membershipType,
      effectiveFrom: memberships.effectiveFrom,
    })
    .from(memberships)
    .where(
      and(
        eq(memberships.churchId, ctx.churchId),
        eq(memberships.personId, personId),
        isNull(memberships.deletedAt),
      ),
    )
    .limit(1);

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
  const [orgUser] = await db
    .select({
      id: organisationUsers.id,
      onboardingCompletedAt: organisationUsers.onboardingCompletedAt,
    })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.churchId, ctx.churchId),
        eq(organisationUsers.userAccountId, ctx.actor.userAccountId),
        eq(organisationUsers.status, 'active'),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);

  if (!orgUser) throw notFound();

  if (!orgUser.onboardingCompletedAt) {
    const now = new Date();
    await db
      .update(organisationUsers)
      .set({
        onboardingCompletedAt: now,
        updatedAt: now,
        updatedBy: ctx.actor.userAccountId,
      })
      .where(eq(organisationUsers.id, orgUser.id));

    await writeAudit(db, ctx, {
      action: 'people.onboarding.completed',
      entityType: 'organisation_user',
      entityId: orgUser.id,
      metadata: {},
    });
  }

  return getOnboardingState(ctx);
}
