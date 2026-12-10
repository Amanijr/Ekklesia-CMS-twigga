import type { Db } from '@/platform/db/client';
import { DEFAULT_PLATFORM_PERMISSIONS } from '@/modules/platform-ops/platform-permissions';
import { findActivePlatformOperatorTwigga } from '@/modules/platform-ops/repository-twigga';

const DEFAULT_PLATFORM_PERMS = [...DEFAULT_PLATFORM_PERMISSIONS];

export type PlatformOperatorRow = {
  id: string;
  userAccountId: string;
  status: string;
  permissions: string[];
};

/** Load active platform operator membership for a user account. */
export async function findActivePlatformOperator(
  db: Db,
  userAccountId: string,
): Promise<PlatformOperatorRow | null> {
  const row = await findActivePlatformOperatorTwigga(userAccountId);
  if (!row) return null;
  const base =
    row.permissions.length > 0 ? row.permissions : [...DEFAULT_PLATFORM_PERMS];
  let breakGlass: string[] = [];
  try {
    const { listActiveBreakGlassPermissions } = await import(
      '@/modules/platform-ops/support-repository'
    );
    breakGlass = await listActiveBreakGlassPermissions(db, userAccountId);
  } catch {
    breakGlass = [];
  }
  const permissions = [...new Set([...base, ...breakGlass])];
  return {
    id: row.id,
    userAccountId: row.userAccountId,
    status: row.status,
    permissions:
      permissions.length > 0 ? permissions : [...DEFAULT_PLATFORM_PERMS],
  };
}
