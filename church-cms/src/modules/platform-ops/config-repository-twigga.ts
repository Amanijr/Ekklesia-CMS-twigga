import {
  getPlatformDoc,
  listPlatformDocs,
  reviveDates,
  setPlatformDoc,
} from '@/platform/twigga/platform-docs';

const CONFIG = 'platform/config';

export type PlatformConfigScope = 'global' | 'defaults' | 'tenant';

function configId(scope: string, churchId?: string | null) {
  return scope === 'tenant' && churchId ? `tenant:${churchId}` : scope;
}

function row(fields: Record<string, unknown>, id: string) {
  return reviveDates({ ...fields, id: String(fields.id ?? id) });
}

export async function getConfigByScopeTwigga(scope: 'global' | 'defaults') {
  const fields = await getPlatformDoc(CONFIG, configId(scope));
  if (!fields || fields.deletedAt) return null;
  return row(fields, configId(scope));
}

export async function getTenantConfigTwigga(churchId: string) {
  const id = configId('tenant', churchId);
  const fields = await getPlatformDoc(CONFIG, id);
  if (!fields || fields.deletedAt) return null;
  return row(fields, id);
}

export async function listTenantConfigsTwigga(limit: number) {
  const rows = (await listPlatformDocs(CONFIG, 500))
    .filter((r) => !r.fields.deletedAt && String(r.fields.scope) === 'tenant')
    .sort((a, b) =>
      String(b.fields.updatedAt).localeCompare(String(a.fields.updatedAt)),
    );
  return rows.slice(0, limit).map((r) => row(r.fields, r.id));
}

export async function upsertConfigTwigga(input: {
  id: string;
  scope: PlatformConfigScope;
  churchId: string | null;
  document: Record<string, unknown>;
  actorUserId: string;
}) {
  const id = configId(input.scope, input.churchId);
  const existing = await getPlatformDoc(CONFIG, id);
  const now = new Date().toISOString();
  if (existing && !existing.deletedAt) {
    await setPlatformDoc(CONFIG, id, {
      ...existing,
      document: input.document,
      updatedAt: now,
      updatedBy: input.actorUserId,
    });
    return String(existing.id ?? id);
  }
  await setPlatformDoc(CONFIG, id, {
    id: input.id,
    scope: input.scope,
    churchId: input.churchId,
    document: input.document,
    createdAt: now,
    updatedAt: now,
    createdBy: input.actorUserId,
    updatedBy: input.actorUserId,
    deletedAt: null,
  });
  return input.id;
}

export async function configLayerStatusTwigga() {
  const rows = (await listPlatformDocs(CONFIG, 500)).filter(
    (r) => !r.fields.deletedAt,
  );
  const byScope: Record<string, number> = {};
  for (const rowDoc of rows) {
    const scope = String(rowDoc.fields.scope);
    byScope[scope] = (byScope[scope] ?? 0) + 1;
  }
  return {
    globalConfigured: (byScope.global ?? 0) > 0,
    defaultsConfigured: (byScope.defaults ?? 0) > 0,
    tenantOverrideCount: byScope.tenant ?? 0,
  };
}
