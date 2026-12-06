/**
 * Normalise list payloads from `apiFetch`.
 * Callers may receive either `T[]` or `{ data: T[] }`.
 */
export function asList<T>(
  payload: T[] | { data: readonly T[] } | null | undefined,
): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return [...payload];
  if (Array.isArray(payload.data)) return [...payload.data];
  return [];
}
