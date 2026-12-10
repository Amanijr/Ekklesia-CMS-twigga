/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './analytics-repository-twigga';
import type { Db } from '@/platform/db/client';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function countChurchesByLifecycle(db: Db) {
   return (twigga.countChurchesByLifecycleTwigga()) as any;
}

export async function countRegistrationApplicationsByStatus(db: Db) {
   return (twigga.countRegistrationApplicationsByStatusTwigga()) as any;
}

export async function countProvisioningByStatus(db: Db) {
   return (twigga.countProvisioningByStatusTwigga()) as any;
}

export async function countSupportCasesByStatus(db: Db) {
   return (twigga.countSupportCasesByStatusTwigga()) as any;
}

export async function countActiveSupportSessions(db: Db): Promise<number> {
   return (twigga.countActiveSupportSessionsTwigga()) as any;
}

export async function countFindingsBySeverity(db: Db) {
   return (twigga.countFindingsBySeverityTwigga()) as any;
}

export async function countRegistrationsSince(db: Db, since: Date) {
   return (twigga.countRegistrationsSinceTwigga(since)) as any;
}
