import type { Ctx } from '@/platform/auth';
import { findActiveOrganisationUserTwigga } from './repository-twigga';

export function shouldCreateAdminMembership(input: {
  roleCode: string;
  personId: string | null | undefined;
  hasExistingMembership: boolean;
}): boolean {
  if (input.roleCode === 'member') return false;
  if (!input.personId) return false;
  if (input.hasExistingMembership) return false;
  return true;
}

/**
 * Church administrators must have Member Side access via a membership row.
 * Never duplicates; never invents a person or grants membership to accounts
 * that are not already organisation users of this church.
 */
export async function ensureChurchAdminHasMembership(
  ctx: Ctx,
  userAccountId: string,
  roleCode: string,
): Promise<{ created: boolean }> {
  const org = await findActiveOrganisationUserTwigga(
    ctx.churchId,
    userAccountId,
  );
  const personId = org?.personId ?? null;
  const { getMembershipForPersonTwigga, insertMembershipTwigga } = await import(
    '@/modules/membership/repository-twigga'
  );
  const existing = personId
    ? await getMembershipForPersonTwigga(ctx, personId)
    : null;
  if (
    !shouldCreateAdminMembership({
      roleCode,
      personId,
      hasExistingMembership: Boolean(existing),
    })
  ) {
    return { created: false };
  }
  await insertMembershipTwigga(ctx, {
    personId: personId!,
    membershipType: 'individual',
    status: 'active',
  });
  return { created: true };
}