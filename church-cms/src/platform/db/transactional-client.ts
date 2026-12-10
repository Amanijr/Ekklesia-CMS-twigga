import { getDb, type Db } from './client';

let txSingleton: Db | null = null;

/** Transactional handle. Twigga work uses the same opaque client as getDb(). */
export function getTransactionalDb(): Db {
  if (txSingleton) return txSingleton;
  txSingleton = getDb();
  return txSingleton;
}

/** Tenant transactions are unnecessary for document storage. */
export function shouldUseTenantTransactions(): boolean {
  return false;
}

/** Test helper. */
export function setTransactionalDbForTests(db: Db | null): void {
  txSingleton = db;
}

/** Build a fresh transactional client (tests / one-offs). */
export function createTransactionalDb(_connectionString: string): Db {
  return getDb();
}
