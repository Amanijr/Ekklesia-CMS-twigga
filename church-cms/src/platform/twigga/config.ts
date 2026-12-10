import { getEnv } from '@/platform/config/env';

/** Server-side Twigga resource IDs and HTTPS endpoints (ekklessia-cms). */
export interface TwiggaConfig {
  projectId: string;
  appId: string;
  authId: string;
  databaseId: string;
  bucketId: string;
  siteId: string;
  appSecret: string | undefined;
  endpoints: {
    auth: string;
    database: string;
    storage: string;
  };
}

/** Read Twigga config from validated env. */
export function getTwiggaConfig(): TwiggaConfig {
  const env = getEnv();
  return {
    projectId: env.TWIGGA_PROJECT_ID,
    appId: env.TWIGGA_APP_ID,
    authId: env.TWIGGA_AUTH_ID,
    databaseId: env.TWIGGA_DATABASE_ID,
    bucketId: env.TWIGGA_BUCKET_ID,
    siteId: env.TWIGGA_SITE_ID,
    appSecret: env.TWIGGA_APP_SECRET,
    endpoints: {
      auth: env.TWIGGA_AUTH_ENDPOINT,
      database: env.TWIGGA_DATABASE_ENDPOINT,
      storage: env.TWIGGA_STORAGE_ENDPOINT,
    },
  };
}
