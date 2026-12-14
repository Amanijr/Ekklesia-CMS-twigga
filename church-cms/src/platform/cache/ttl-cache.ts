/** Process-local TTL cache for rarely changing Twigga documents. */

export function createTtlCache<V>(ttlMs: number) {
  const map = new Map<string, { at: number; value: V }>();
  return {
    get(key: string): V | undefined {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (Date.now() - hit.at > ttlMs) {
        map.delete(key);
        return undefined;
      }
      return hit.value;
    },
    set(key: string, value: V): void {
      map.set(key, { at: Date.now(), value });
    },
    delete(key: string): void {
      map.delete(key);
    },
  };
}
