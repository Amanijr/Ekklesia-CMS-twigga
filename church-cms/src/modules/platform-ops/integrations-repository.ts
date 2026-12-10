/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './integrations-repository-twigga';
import type { Db } from '@/platform/db/client';
import type { IntegrationCatalogueEntry } from './integrations-catalogue';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function listIntegrationRows(db: Db) {
   return (twigga.listIntegrationRowsTwigga()) as any;
}

export async function upsertIntegrationFromCatalogue(
  db: Db,
  entry: IntegrationCatalogueEntry,
  configSummary: Record<string, unknown>,
) {
   return (twigga.upsertIntegrationFromCatalogueTwigga(entry, configSummary)) as any;
}

export async function findWebhookByIdempotencyKey(db: Db, key: string) {
   return (twigga.findWebhookByIdempotencyKeyTwigga(key)) as any;
}

export async function findWebhookById(db: Db, id: string) {
   return (twigga.findWebhookByIdTwigga(id)) as any;
}

export async function insertWebhookEvent(
  db: Db,
  input: {
    id: string;
    integrationCode: string;
    direction: string;
    eventType: string;
    churchId?: string | null;
    correlationId?: string | null;
    idempotencyKey?: string | null;
    payloadRedacted: Record<string, unknown>;
    httpStatus?: number | null;
    processingStatus: string;
    errorMessage?: string | null;
    durationMs?: number | null;
    metadata?: Record<string, unknown>;
  },
) {
   return (twigga.insertWebhookEventTwigga(input)) as any;
}

export async function updateWebhookEvent(
  db: Db,
  id: string,
  patch: Partial<{
    processingStatus: string;
    httpStatus: number | null;
    errorMessage: string | null;
    durationMs: number | null;
    processedAt: Date | null;
    retryCount: number;
    churchId: string | null;
  }>,
) {
   return (twigga.updateWebhookEventTwigga(id, patch)) as any;
}

export async function insertWebhookAttempt(
  db: Db,
  input: {
    eventId: string;
    attemptNumber: number;
    outcome: string;
    httpStatus?: number | null;
    durationMs?: number | null;
    errorMessage?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
   return (twigga.insertWebhookAttemptTwigga(input)) as any;
}

export async function listWebhookEvents(
  db: Db,
  query: {
    integrationCode?: string;
    direction?: string;
    status?: string;
    limit: number;
  },
) {
   return (twigga.listWebhookEventsTwigga(query)) as any;
}

export async function listWebhookAttempts(db: Db, eventId: string) {
   return (twigga.listWebhookAttemptsTwigga(eventId)) as any;
}

export async function countWebhookOutcomesSince(
  db: Db,
  integrationCode: string,
  since: Date,
): Promise<{ succeeded: number; failed: number; total: number }> {
   return (twigga.countWebhookOutcomesSinceTwigga(integrationCode, since)) as any;
}

export async function countMessageDeliveryOutcomesSince(
  db: Db,
  since: Date,
): Promise<{ sent: number; delivered: number; failed: number; total: number }> {
   return (twigga.countMessageDeliveryOutcomesSinceTwigga(since)) as any;
}

export async function recentFailedJobs(db: Db, since: Date, limit: number) {
   return (twigga.recentFailedJobsTwigga(since, limit)) as any;
}

export async function nextAttemptNumber(db: Db, eventId: string) {
   return (twigga.nextAttemptNumberTwigga(eventId)) as any;
}
