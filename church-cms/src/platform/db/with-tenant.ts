import type { Db } from './client';
import { getDb } from './client';

/**
 * Run tenant-scoped work. Document storage enforces church scope in
 * repository queries via Ctx.churchId.
 */
export async function withTenantTx<T>(
  churchId: string,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  void churchId;
  return fn(getDb());
}
