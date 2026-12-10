import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';
import { PASTOR_ROLE_CODES } from './constants';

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

export async function findUserIdForPersonTwigga(ctx: Ctx, personId: string) {
  const rows = await docs(ctx, 'organisation_users');
  const match = rows.find((r) => String(r.personId) === personId);
  return match ? String(match.userAccountId) : null;
}

export async function findActiveUserIdForPersonTwigga(
  ctx: Ctx,
  personId: string,
) {
  const rows = await docs(ctx, 'organisation_users');
  const match = rows.find(
    (r) =>
      String(r.personId) === personId &&
      String(r.status ?? 'active') === 'active',
  );
  return match ? String(match.userAccountId) : null;
}

export async function listBookablePastorsTwigga(ctx: Ctx) {
  const now = Date.now();
  const pastorCodes = new Set<string>(PASTOR_ROLE_CODES);
  const [assignments, roles, orgUsers] = await Promise.all([
    docs(ctx, 'role_assignments'),
    docs(ctx, 'roles'),
    docs(ctx, 'organisation_users'),
  ]);
  const roleById = new Map(roles.map((r) => [String(r.id), r]));
  const orgByUser = new Map(
    orgUsers.map((r) => [String(r.userAccountId), r]),
  );

  const map = new Map<
    string,
    {
      personId: string;
      userAccountId: string;
      displayName: string;
      roleCodes: string[];
    }
  >();

  for (const assignment of assignments) {
    const effectiveTo = assignment.effectiveTo
      ? Date.parse(String(assignment.effectiveTo))
      : null;
    if (effectiveTo != null && effectiveTo <= now) continue;
    const role = roleById.get(String(assignment.roleId));
    if (!role) continue;
    const roleCode = String(role.code ?? '');
    if (!pastorCodes.has(roleCode)) continue;
    const org = orgByUser.get(String(assignment.userAccountId));
    if (!org?.personId) continue;
    const personId = String(org.personId);
    const person = await twiggaGetDocument(
      churchCollection(ctx.churchId, 'people'),
      personId,
    );
    const displayName =
      person && !person.deletedAt && typeof person.displayName === 'string'
        ? person.displayName
        : 'Pastor';
    const existing = map.get(personId);
    if (existing) {
      if (!existing.roleCodes.includes(roleCode)) {
        existing.roleCodes.push(roleCode);
      }
    } else {
      map.set(personId, {
        personId,
        userAccountId: String(assignment.userAccountId),
        displayName,
        roleCodes: [roleCode],
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName),
  );
}
