import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).optional(),
  /**
   * Tenant RLS transaction driver:
   * - `auto` (default): local pg + Neon WebSocket Pool when WebSocket exists
   * - `on`: always use transactional client (Neon WS on hosted)
   * - `off`: skip set_config txs; rely on app church_id filters only
   */
  DATABASE_TX_MODE: z.enum(['auto', 'on', 'off']).default('auto'),
  APP_URL: z.string().url().optional(),

  /**
   * Optional root domain (no protocol). Reserved for future host routing;
   * platform console is path-based at `/platform` on the main app host.
   */
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1).optional(),
  /** Legacy subdomain label (default `platform`); redirects to `/platform`. */
  NEXT_PUBLIC_PLATFORM_SUBDOMAIN: z.string().min(1).optional(),
  /** Legacy full host override; redirects to main-app `/platform`. */
  NEXT_PUBLIC_PLATFORM_HOST: z.string().min(1).optional(),

  /** Better Auth (ADR-0002). Required for real login; generate with `openssl rand -base64 32`. */
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  /** Public origin Better Auth uses for callbacks/cookies (defaults to APP_URL). */
  BETTER_AUTH_URL: z.string().url().optional(),
  /**
   * When "1" (and not production), allow x-dev-* headers as a session fallback.
   * Must never be "1" in production deploys.
   */
  ALLOW_DEV_AUTH: z.enum(['0', '1']).default('1'),

  /**
   * Twigga platform (BongoCloud). Defaults use Twigga storage, auth, and Document DB.
   * Secrets stay server-only.
   */
  TWIGGA_PROJECT_ID: z.string().min(1).default('ekklessia-cms'),
  TWIGGA_APP_ID: z.string().min(1).default('3N9nR9KZ6Xb0oGt5CFWVCKwYVqy'),
  TWIGGA_AUTH_ID: z.string().min(1).default('3N9nR6antVTWDtfWrC2oWftqXtO'),
  TWIGGA_DATABASE_ID: z.string().min(1).default('3N9nRCcx9tpSJhpTIjEUXVwbebw'),
  TWIGGA_BUCKET_ID: z.string().min(1).default('3N9nREvgbNZnFKS3VNjZHUpNt9d'),
  TWIGGA_SITE_ID: z.string().min(1).default('3n9nrekx8dfleq6at6dffurojk3'),
  TWIGGA_APP_SECRET: z.string().min(1).optional(),
  TWIGGA_AUTH_ENDPOINT: z
    .string()
    .url()
    .default('https://account.bongocloud.co.tz'),
  TWIGGA_DATABASE_ENDPOINT: z
    .string()
    .url()
    .default('https://database.bongocloud.co.tz'),
  TWIGGA_STORAGE_ENDPOINT: z
    .string()
    .url()
    .default('https://storage.bongocloud.co.tz'),
  /** Optional pre-minted Bearer for server-side Twigga calls (prefer service sign-in). */
  TWIGGA_ACCESS_TOKEN: z.string().min(1).optional(),
  TWIGGA_SERVICE_EMAIL: z.string().email().optional(),
  TWIGGA_SERVICE_PASSWORD: z.string().min(1).optional(),
  /** Twigga Object Storage by default; set local for disk media. */
  STORAGE_PROVIDER: z.enum(['local', 'twigga']).default('twigga'),
  /** Twigga CMS session bridge by default; set better-auth for the legacy IdP. */
  AUTH_PROVIDER: z.enum(['better-auth', 'twigga']).default('twigga'),
  /** Twigga Document DB by default; set postgres for the legacy database. */
  DB_PROVIDER: z.enum(['postgres', 'twigga']).default('twigga'),

  /** stub (default) | smsgate (testing) | sendly (live SMS) | briq (prod) | http (generic) */
  NOTIFY_PROVIDER: z
    .enum(['stub', 'smsgate', 'sendly', 'briq', 'http'])
    .default('stub'),
  NOTIFY_SMS_URL: z.string().url().optional(),
  NOTIFY_WHATSAPP_URL: z.string().url().optional(),
  NOTIFY_API_KEY: z.string().min(1).optional(),
  NOTIFY_SENDER_ID: z.string().min(1).optional(),
  /** Shared secret for generic notify webhooks (Bearer / plain HMAC). */
  NOTIFY_WEBHOOK_SECRET: z.string().min(1).optional(),
  /** When "1", createMessageJob also dispatches via the adapter. */
  NOTIFY_AUTO_DISPATCH: z.enum(['0', '1']).default('0'),

  /**
   * SMSGate (Android SMS Gateway) — testing only, same as RentFlow.
   * @see https://docs.sms-gate.app/
   */
  SMSGATE_URL: z.string().url().optional(),
  SMSGATE_USERNAME: z.string().min(1).optional(),
  SMSGATE_PASSWORD: z.string().min(1).optional(),
  SMSGATE_TIMEOUT: z.coerce.number().int().positive().default(15),
  /** Comma-separated numbers or `*` (allow all). Required when NOTIFY_PROVIDER=smsgate. */
  SMS_TEST_RECIPIENTS: z.string().min(1).optional(),
  /** Comma-separated emails or `*` (allow all) for platform messaging test emails. */
  EMAIL_TEST_RECIPIENTS: z.string().min(1).optional(),

  /** Sendly — https://docs.usesendly.cc */
  SENDLY_API_KEY: z.string().min(1).optional(),
  SENDLY_KEY: z.string().min(1).optional(),
  SENDLY_BASE_URL: z.string().url().default('https://api.usesendly.cc'),
  /** Optional approved sender name (`from`). Omit to use the workspace default. */
  SENDLY_SENDER_ID: z.string().min(1).optional(),
  /** Optional verified email sender. Omit to use the workspace default. */
  SENDLY_EMAIL_FROM: z.string().min(1).optional(),
  /** Standard Webhooks secret (`whsec_…`). Falls back to NOTIFY_WEBHOOK_SECRET. */
  SENDLY_WEBHOOK_SECRET: z.string().min(1).optional(),

  /** Resend transactional email — https://resend.com/docs */
  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_FROM: z.string().min(1).optional(),
  RESEND_WEBHOOK_SECRET: z.string().min(1).optional(),

  /** Briq Karibu — https://docs.briq.tz */
  BRIQ_API_KEY: z.string().min(1).optional(),
  BRIQ_BASE_URL: z.string().url().default('https://karibu.briq.tz'),
  BRIQ_SENDER_ID: z.string().min(1).optional(),
  BRIQ_APP_ID: z.string().min(1).optional(),
  BRIQ_WHATSAPP_SENDER: z.string().min(1).optional(),
  /** Webhook signing secret (X-Briq-Signature: sha256=…). Falls back to NOTIFY_WEBHOOK_SECRET. */
  BRIQ_WEBHOOK_SECRET: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

const TWIGGA_ENV_ALIASES: ReadonlyArray<readonly [string, string]> = [
  ['TWIGGA_AUTH_ENDPOINT', 'TWIGGA_AUTH_URL'],
  ['TWIGGA_DATABASE_ENDPOINT', 'TWIGGA_DATABASE_URL'],
  ['TWIGGA_STORAGE_ENDPOINT', 'TWIGGA_STORAGE_URL'],
  ['TWIGGA_AUTH_ID', 'TWIGGA_AUTH_RESOURCE_ID'],
  ['TWIGGA_DATABASE_ID', 'TWIGGA_DATABASE_RESOURCE_ID'],
  ['TWIGGA_BUCKET_ID', 'TWIGGA_STORAGE_RESOURCE_ID'],
  ['TWIGGA_SITE_ID', 'TWIGGA_HOSTING_RESOURCE_ID'],
];

/** Copy console credential names onto the canonical Twigga env keys. */
function withTwiggaAliases(
  source: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  const env = { ...source };
  for (const [canonical, alias] of TWIGGA_ENV_ALIASES) {
    if (!env[canonical] && env[alias]) {
      env[canonical] = env[alias];
    }
  }
  return env;
}

/** Validate process.env once. Call from server entrypoints only. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(withTwiggaAliases(process.env));
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${parsed.error.message}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test helper to clear cached env. */
export function resetEnvCache(): void {
  cached = null;
}
