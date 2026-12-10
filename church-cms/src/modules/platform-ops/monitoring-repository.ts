/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './monitoring-repository-twigga';
import type { Db } from '@/platform/db/client';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function countMessageJobsByStatus(db: Db, since: Date) {
   return (twigga.countMessageJobsByStatusTwigga(since)) as any;
}

export async function listMessageJobs(
  db: Db,
  query: {
    status?: string;
    channel?: string;
    limit: number;
    since?: Date;
  },
) {
   return (twigga.listMessageJobsTwigga(query)) as any;
}

export async function countDeliveriesByStatus(db: Db, since: Date) {
   return (twigga.countDeliveriesByStatusTwigga(since)) as any;
}

export async function listMessageDeliveries(
  db: Db,
  query: { status?: string; limit: number; since?: Date },
) {
   return (twigga.listMessageDeliveriesTwigga(query)) as any;
}

export async function countActiveSessions(db: Db) {
   return (twigga.countActiveSessionsTwigga()) as any;
}

export async function countOpenFindings(db: Db) {
   return (twigga.countOpenFindingsMonitoringTwigga()) as any;
}

export async function countFailedProvisioning(db: Db, since: Date) {
   return (twigga.countFailedProvisioningSinceTwigga(since)) as any;
}

export async function countFailedWebhooks(db: Db, since: Date) {
   return (twigga.countFailedWebhooksTwigga(since)) as any;
}

export async function countPlatformAuditsSince(db: Db, since: Date) {
   return (twigga.countPlatformAuditsSinceTwigga(since)) as any;
}

export async function findAuditsByRequestId(db: Db, requestId: string) {
   return (twigga.findAuditsByRequestIdTwigga(requestId)) as any;
}

export async function findWebhooksByCorrelation(db: Db, correlationId: string) {
   return (twigga.findWebhooksByCorrelationTwigga(correlationId)) as any;
}

export async function listRecentFailures(db: Db, since: Date, limit: number) {
   return (twigga.listRecentFailuresTwigga(since, limit)) as any;
}

/** Lightweight DB evidence — connectivity via church count. */
export async function probeDatabase(db: Db): Promise<{
  ok: boolean;
  latencyMs: number;
  churches: number;
}> {
   return (twigga.probeDatabaseTwigga()) as any;
}
