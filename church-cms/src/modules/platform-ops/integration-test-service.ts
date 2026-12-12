import type { PlatformCtx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { getEnv } from '@/platform/config';
import { writePlatformAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { notFound } from '@/platform/errors';
import { listPlatformDocs, setPlatformDoc } from '@/platform/twigga/platform-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import {
  assertPlatformIntegrationsRead,
  assertPlatformIntegrationsWrite,
} from './policies';
import { INTEGRATION_CATALOGUE } from './integrations-catalogue';

const RUNS = 'platform/integration_test_runs';

type TestResult = {
  id: string;
  provider: string;
  environment: string;
  testType: string;
  startedAt: string;
  completedAt: string;
  ok: boolean;
  supported: boolean;
  responseTimeMs: number;
  summary: string;
  correlationId: string;
  initiatedBy: string;
};

function environmentName(): string {
  return process.env.NODE_ENV === 'production' ? 'production' : 'development';
}

async function probeResend(): Promise<{ ok: boolean; supported: boolean; summary: string }> {
  const key = getEnv().RESEND_API_KEY;
  if (!key) {
    return {
      ok: false,
      supported: true,
      summary: 'Resend is not configured. No credential check was sent.',
    };
  }
  let res: Response;
  try {
    res = await fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return {
      ok: false,
      supported: true,
      summary: 'Resend did not respond to the credential check.',
    };
  }
  if (res.ok) {
    return {
      ok: true,
      supported: true,
      summary: 'Resend accepted the configured credential.',
    };
  }
  return {
    ok: false,
    supported: true,
    summary: `Resend credential check returned HTTP ${res.status}.`,
  };
}

async function probeDatabase(): Promise<{ ok: boolean; supported: boolean; summary: string }> {
  try {
    const rows = await twiggaQueryDocuments('church_index', { limit: 1 });
    return {
      ok: true,
      supported: true,
      summary: `Document database responded. Sample read returned ${rows.length} church index row.`,
    };
  } catch {
    return {
      ok: false,
      supported: true,
      summary: 'Document database did not respond to a read probe.',
    };
  }
}

function configurationSummary(code: string): {
  ok: boolean;
  supported: boolean;
  summary: string;
} {
  const env = getEnv();
  switch (code) {
    case 'notify.stub':
      return {
        ok: env.NOTIFY_PROVIDER === 'stub',
        supported: true,
        summary:
          env.NOTIFY_PROVIDER === 'stub'
            ? 'Notify stub is the active messaging provider.'
            : 'Notify stub is not the active messaging provider.',
      };
    case 'notify.sendly': {
      const configured = Boolean(env.SENDLY_API_KEY ?? env.SENDLY_KEY);
      return {
        ok: configured,
        supported: true,
        summary: configured
          ? 'Sendly credentials are configured. A live send is available from messaging testing and is not performed by this check.'
          : 'Sendly credentials are not configured.',
      };
    }
    case 'notify.briq': {
      const configured = Boolean(env.BRIQ_API_KEY && env.BRIQ_SENDER_ID);
      return {
        ok: configured,
        supported: true,
        summary: configured
          ? 'Briq credentials are configured. This check does not send a message.'
          : 'Briq credentials are not configured.',
      };
    }
    case 'notify.smsgate': {
      const configured = Boolean(
        env.SMSGATE_URL && env.SMSGATE_USERNAME && env.SMSGATE_PASSWORD,
      );
      return {
        ok: configured,
        supported: true,
        summary: configured
          ? 'SMSGate configuration is present. This check does not send a message.'
          : 'SMSGate configuration is incomplete.',
      };
    }
    case 'notify.http': {
      const configured = Boolean(env.NOTIFY_SMS_URL || env.NOTIFY_WHATSAPP_URL);
      return {
        ok: configured,
        supported: true,
        summary: configured
          ? 'HTTP notify endpoints are configured. This check does not send a message.'
          : 'HTTP notify endpoints are not configured.',
      };
    }
    case 'email.resend':
      return {
        ok: Boolean(env.RESEND_API_KEY),
        supported: true,
        summary: env.RESEND_API_KEY
          ? 'Resend API key is configured.'
          : 'Resend API key is not configured.',
      };
    case 'auth.smtp': {
      const configured = Boolean(
        process.env.AUTH_SMTP_HOST?.trim() &&
          process.env.AUTH_SMTP_USER?.trim() &&
          process.env.AUTH_SMTP_PASS?.trim(),
      );
      return {
        ok: configured,
        supported: true,
        summary: configured
          ? 'SMTP host and credentials are configured. This check does not send mail.'
          : 'SMTP is not fully configured.',
      };
    }
    case 'auth.better_auth':
      return {
        ok: false,
        supported: false,
        summary:
          'Better Auth is not the active session provider while Twigga authentication is enabled.',
      };
    case 'payments':
      return {
        ok: false,
        supported: false,
        summary: 'No payment gateway is configured, so a sandbox payment test is unavailable.',
      };
    case 'storage.twigga':
      return {
        ok: Boolean(getEnv().TWIGGA_BUCKET_ID),
        supported: true,
        summary: getEnv().TWIGGA_BUCKET_ID
          ? 'Object storage bucket identifier is configured. This check does not upload a file.'
          : 'Object storage bucket identifier is not set in the environment.',
      };
    default:
      return {
        ok: false,
        supported: false,
        summary: 'This provider has no safe diagnostic test.',
      };
  }
}

export async function runIntegrationTest(ctx: PlatformCtx, code: string) {
  assertPlatformIntegrationsWrite(ctx);
  const known =
    code === 'database.twigga' ||
    code === 'storage.twigga' ||
    INTEGRATION_CATALOGUE.some((entry) => entry.code === code);
  if (!known) throw notFound();

  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const outcome =
    code === 'database.twigga'
      ? await probeDatabase()
      : code === 'email.resend'
        ? await probeResend()
        : configurationSummary(code);

  const completedAt = new Date().toISOString();
  const result: TestResult = {
    id: newId(),
    provider: code,
    environment: environmentName(),
    testType: code === 'database.twigga' || code === 'email.resend'
      ? 'connectivity'
      : 'configuration',
    startedAt,
    completedAt,
    ok: outcome.ok,
    supported: outcome.supported,
    responseTimeMs: Date.now() - started,
    summary: outcome.summary,
    correlationId: ctx.requestId,
    initiatedBy: ctx.actor.userAccountId,
  };

  await setPlatformDoc(RUNS, result.id, result);
  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.integration.test',
    entityType: 'integration',
    entityId: code,
    metadata: sanitizeAuditMetadata({
      ok: result.ok,
      supported: result.supported,
      testType: result.testType,
      responseTimeMs: result.responseTimeMs,
    }),
  });
  return result;
}

export async function listIntegrationTests(ctx: PlatformCtx, provider?: string) {
  assertPlatformIntegrationsRead(ctx);
  const rows = await listPlatformDocs(
    RUNS,
    100,
    provider ? [{ fieldPath: 'provider', op: '==', value: provider }] : undefined,
  );
  const items = rows
    .map((row) => row.fields)
    .filter((fields) => !provider || fields.provider === provider)
    .sort((a, b) =>
      String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')),
    )
    .slice(0, 40)
    .map((fields) => ({
      id: String(fields.id ?? ''),
      provider: String(fields.provider ?? ''),
      testType: String(fields.testType ?? ''),
      ok: fields.ok === true,
      supported: fields.supported !== false,
      responseTimeMs: Number(fields.responseTimeMs ?? 0),
      summary: String(fields.summary ?? ''),
      startedAt: String(fields.startedAt ?? ''),
      correlationId: String(fields.correlationId ?? ''),
    }));
  return { items };
}
