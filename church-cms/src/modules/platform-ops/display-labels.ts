import type { Db } from '@/platform/db/client';

/** Resolve church ids → names for platform UI (never show raw UUIDs). */
export async function churchNameById(
  db: Db,
  ids: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  
    const { getChurchByIdTwigga } = await import(
      '@/modules/churches/repository-twigga'
    );
    for (const id of unique) {
      const church = await getChurchByIdTwigga(id);
      if (church) map.set(id, church.name);
    }
    return map;
}

/** Resolve user account ids → email (fallback display name not available here). */
export async function emailByUserAccountId(
  db: Db,
  ids: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  
    const { findIdentityAccountById } = await import(
      '@/platform/auth/identity-twigga'
    );
    for (const id of unique) {
      const account = await findIdentityAccountById(id);
      if (account?.email) map.set(id, account.email);
    }
    return map;
}

export function labelOrDash(
  map: Map<string, string>,
  id: string | null | undefined,
): string {
  if (!id) return '—';
  return map.get(id) ?? '—';
}
