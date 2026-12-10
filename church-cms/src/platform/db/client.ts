import { getEnv } from '@/platform/config';

/**
 * Opaque handle passed through repositories.
 * Twigga repositories ignore the client; Postgres drivers are not opened.
 */
export type Db = object;

let singleton: Db | null = null;

/** Kept for callers that previously built a Postgres client. */
export function createDb(_connectionString: string): Db {
  return {};
}

function twiggaDbStub(): Db {
  return new Proxy(
    {},
    {
      get() {
        throw new Error('Postgres is not used when DB_PROVIDER=twigga');
      },
    },
  ) as Db;
}

/** Lazily create the process-wide DB handle from validated env. */
export function getDb(): Db {
  if (singleton) return singleton;
  const env = getEnv();
  if (env.DB_PROVIDER === 'twigga') {
    singleton = twiggaDbStub();
    return singleton;
  }
  singleton = {};
  return singleton;
}

/** Test helper. */
export function setDbForTests(db: Db | null): void {
  singleton = db;
}
