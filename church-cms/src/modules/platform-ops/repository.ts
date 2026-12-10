/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';
import type {
  ListFindingsQuery,
  ListPlatformAuditQuery,
} from './schemas';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function countChurches(db: Db): Promise<number> {
  return (twigga.countChurchesTwigga()) as any;
}

export async function countPeople(db: Db): Promise<number> {
  return (twigga.countPeopleTwigga()) as any;
}

export async function countActiveMemberships(db: Db): Promise<number> {
  return (twigga.countActiveMembershipsTwigga()) as any;
}

export async function countAttendanceCheckinsSince(
  db: Db,
  since: Date,
): Promise<number> {
  return (twigga.countAttendanceCheckinsSinceTwigga(since)) as any;
}

export async function countMessageDeliveriesSince(
  db: Db,
  since: Date,
): Promise<number> {
  return (twigga.countMessageDeliveriesSinceTwigga(since)) as any;
}

export async function countOpenFindings(db: Db): Promise<{
  open: number;
  critical: number;
}> {
  return (twigga.countOpenFindingsTwigga()) as any;
}

export async function countFailedMessageJobsSince(
  db: Db,
  since: Date,
): Promise<number> {
  return (twigga.countFailedMessageJobsSinceTwigga(since)) as any;
}

export async function countAuthFailureAuditsSince(
  db: Db,
  since: Date,
): Promise<number> {
  return (twigga.countAuthFailureAuditsSinceTwigga(since)) as any;
}

export async function listChurches(
  db: Db,
  query: {
    q?: string;
    lifecycleStatus?: string;
    limit?: number;
  } = {},
) {
  return (twigga.listChurchesTwigga(query)) as any;
}

export async function getChurchById(db: Db, churchId: string) {
  return (twigga.getChurchByIdTwigga(churchId)) as any;
}

export async function churchCounts(db: Db, churchId: string) {
  return (twigga.churchCountsTwigga(churchId)) as any;
}

export async function listPlatformAudit(
  db: Db,
  query: ListPlatformAuditQuery,
) {
  return (twigga.listPlatformAuditTwigga(query)) as any;
}

export async function getPlatformAuditById(db: Db, id: string) {
  return (twigga.getPlatformAuditByIdTwigga(id)) as any;
}

export async function listPlatformAuditByRequestId(
  db: Db,
  requestId: string,
  limit = 25,
) {
   return (twigga.listPlatformAuditByRequestIdTwigga(requestId, limit)) as any;
}

/** Church-plane `audit_events` — tenant user activity across churches. */
export async function listTenantAudit(
  db: Db,
  query: ListPlatformAuditQuery,
) {
  return (twigga.listTenantAuditTwigga(query)) as any;
}

export async function getTenantAuditById(db: Db, id: string) {
  return (twigga.getTenantAuditByIdTwigga(id)) as any;
}

export async function deletePlatformAudit(
  db: Db,
  before?: Date,
): Promise<number> {
  return (twigga.deletePlatformAuditTwigga(before)) as any;
}

export async function deleteTenantAudit(
  db: Db,
  before?: Date,
): Promise<number> {
  return (twigga.deleteTenantAuditTwigga(before)) as any;
}

export async function countPlatformAudit(db: Db, before?: Date) {
  return (twigga.countPlatformAuditTwigga(before)) as any;
}

export async function countTenantAudit(db: Db, before?: Date) {
  return (twigga.countTenantAuditTwigga(before)) as any;
}

export async function listDistinctAuditEntityTypes(
  db: Db,
  scope: 'platform' | 'tenant',
) {
   return (twigga.listDistinctAuditEntityTypesTwigga(scope)) as any;
}

export async function listFindings(db: Db, query: ListFindingsQuery) {
  return (twigga.listFindingsTwigga(query)) as any;
}

export async function getFindingById(db: Db, id: string) {
  return (twigga.getFindingByIdTwigga(id)) as any;
}

export async function updateFindingStatus(
  db: Db,
  id: string,
  status: string,
  actorUserId: string,
) {
   return (twigga.updateFindingStatusTwigga(id, status, actorUserId)) as any;
}

export async function upsertFinding(
  db: Db,
  input: {
    detectorKey: string;
    severity: string;
    category: string;
    title: string;
    churchId?: string;
    evidence?: Record<string, unknown>;
  },
) {
  return (twigga.upsertFindingTwigga(input)) as any;
}

export async function listOperators(db: Db) {
  return (twigga.listOperatorsTwigga()) as any;
}

export async function insertOperator(
  db: Db,
  input: {
    userAccountId: string;
    permissions?: string[];
    actorUserId: string;
  },
) {
  return (twigga.insertOperatorTwigga(input)) as any;
}

export async function accessSummary(db: Db) {
  return (twigga.accessSummaryTwigga()) as any;
}

export async function listMetricSeries(
  db: Db,
  metricKey: string,
  sinceDate: string,
) {
  return (twigga.listMetricSeriesTwigga(metricKey, sinceDate)) as any;
}

export async function upsertMetricSnapshot(
  db: Db,
  input: {
    snapshotDate: string;
    metricKey: string;
    value: number;
    churchId?: string;
  },
) {
  return (twigga.upsertMetricSnapshotTwigga(input)) as any;
}

export async function recentFindings(db: Db, limit: number) {
  return (twigga.recentFindingsTwigga(limit)) as any;
}

export async function countRoleAssignAuditsSince(
  db: Db,
  since: Date,
): Promise<number> {
  return (twigga.countRoleAssignAuditsSinceTwigga(since)) as any;
}

export async function countExportsSince(db: Db, since: Date): Promise<number> {
  return (twigga.countExportsSinceTwigga(since)) as any;
}

export async function findChurchBySlug(db: Db, slug: string) {
  return (twigga.findChurchBySlugTwigga(slug)) as any;
}

export async function findUserAccountByEmail(db: Db, email: string) {
  return (twigga.findUserAccountByEmailTwigga(email)) as any;
}

export async function findUserAccountByPhone(db: Db, phoneE164: string) {
  return (twigga.findUserAccountByPhoneTwigga(phoneE164)) as any;
}

export async function insertChurch(
  db: Db,
  input: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    defaultLocale: string;
    actorUserId: string;
    lifecycleStatus?: string;
  },
) {
  return (twigga.insertChurchTwigga(input)) as any;
}

export async function bootstrapChurchRoles(
  db: Db,
  churchId: string,
  actorUserId: string,
): Promise<{ administratorRoleId: string; memberRoleId: string }> {
   return (twigga.bootstrapChurchRolesTwigga(churchId, actorUserId)) as any;
}

export async function insertChurchAdminBundle(
  db: Db,
  input: {
    churchId: string;
    actorUserId: string;
    administratorRoleId: string;
    personId: string;
    userAccountId: string;
    displayName: string;
    email: string;
    phoneE164?: string | null;
  },
) {
  return (twigga.insertChurchAdminBundleTwigga(input)) as any;
}

export async function insertDefaultEventTypes(
  db: Db,
  churchId: string,
  actorUserId: string,
) {
   return (twigga.insertDefaultEventTypesTwigga(churchId, actorUserId)) as any;
}
