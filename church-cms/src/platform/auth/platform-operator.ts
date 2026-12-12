import type { Db } from '@/platform/db/client';
import { findActivePlatformOperatorTwigga } from '@/modules/platform-ops/repository-twigga';

export type PlatformOperatorRow = {
  id: string;
  userAccountId: string;
  status: string;
  permissions: string[];
};

/**
 * Permissions stored on the operator record, plus any active break-glass grants.
 * Missing or empty stored lists grant nothing. Never fills in a default catalogue.
 */
export function resolveStoredOperatorPermissions(
  stored: readonly unknown[] | null | undefined,
  breakGlass: readonly string[] = [],
): string[] {
  const base = Array.isArray(stored)
    ? stored.filter((p): p is string => typeof p === 'string' && p.length > 0)
    : [];
  return [...new Set([...base, ...breakGlass])];
}

/** Load active platform operator membership for a user account. */
export async function findActivePlatformOperator(
  db: Db,
  userAccountId: string,
): Promise<PlatformOperatorRow | null> {
  const row = await findActivePlatformOperatorTwigga(userAccountId);
  if (!row) return null;
  let breakGlass: string[] = [];
  try {
    const { listActiveBreakGlassPermissions } = await import(
      '@/modules/platform-ops/support-repository'
    );
    breakGlass = await listActiveBreakGlassPermissions(db, userAccountId);
  } catch {
    breakGlass = [];
  }
  return {
    id: row.id,
    userAccountId: row.userAccountId,
    status: row.status,
    permissions: resolveStoredOperatorPermissions(row.permissions, breakGlass),
  };
}
