/**
 * Instant paint from the last successful JSON payload.
 * Session-scoped so a shared device does not keep another member's feed.
 */

function canUse(): boolean {
  return typeof window !== 'undefined' && typeof sessionStorage !== 'undefined';
}

export function readSnapshot<T>(key: string): T | null {
  if (!canUse()) return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeSnapshot(key: string, value: unknown): void {
  if (!canUse()) return;
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
}

export function clearSnapshot(key: string): void {
  if (!canUse()) return;
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const SNAPSHOT_KEYS = {
  memberSession: 'ek.snap.member.session',
  memberHome: 'ek.snap.member.home',
  memberFeed: 'ek.snap.member.feed',
  adminHome: 'ek.snap.admin.home',
  adminSession: 'ek.snap.admin.session',
} as const;
