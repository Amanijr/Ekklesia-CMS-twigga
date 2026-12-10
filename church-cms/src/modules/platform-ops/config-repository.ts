/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './config-repository-twigga';
import type { Db } from '@/platform/db/client';
/* eslint-disable @typescript-eslint/no-explicit-any */

export type PlatformConfigScope = 'global' | 'defaults' | 'tenant';

export async function getConfigByScope(
  db: Db,
  scope: 'global' | 'defaults',
) {
   return (twigga.getConfigByScopeTwigga(scope)) as any;
}

export async function getTenantConfig(db: Db, churchId: string) {
   return (twigga.getTenantConfigTwigga(churchId)) as any;
}

export async function listTenantConfigs(db: Db, limit: number) {
   return (twigga.listTenantConfigsTwigga(limit)) as any;
}

export async function upsertConfig(
  db: Db,
  input: {
    id: string;
    scope: PlatformConfigScope;
    churchId: string | null;
    document: Record<string, unknown>;
    actorUserId: string;
  },
) {
   return (twigga.upsertConfigTwigga(input)) as any;
}

export async function configLayerStatus(db: Db) {
   return (twigga.configLayerStatusTwigga()) as any;
}
