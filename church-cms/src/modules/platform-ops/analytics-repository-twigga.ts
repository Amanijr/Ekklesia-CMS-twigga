import { churchCollection } from '@/platform/db/tenant-docs';
import { listChurchIds, listPlatformDocs } from '@/platform/twigga/platform-docs';
import { twiggaGetDocument } from '@/platform/twigga/document';

export async function countChurchesByLifecycleTwigga() {
  const out: Record<string, number> = {};
  for (const churchId of await listChurchIds()) {
    const fields = await twiggaGetDocument(
      churchCollection(churchId, 'church_profile'),
      'self',
    );
    if (!fields || fields.deletedAt) continue;
    const status = String(fields.lifecycleStatus ?? 'active');
    out[status] = (out[status] ?? 0) + 1;
  }
  return out;
}

function countBy(
  rows: Array<{ fields: Record<string, unknown> }>,
  key: string,
  pred?: (f: Record<string, unknown>) => boolean,
) {
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (row.fields.deletedAt) continue;
    if (pred && !pred(row.fields)) continue;
    const value = String(row.fields[key] ?? '');
    out[value] = (out[value] ?? 0) + 1;
  }
  return out;
}

export async function countRegistrationApplicationsByStatusTwigga() {
  return countBy(
    await listPlatformDocs('platform/registration_applications', 500),
    'status',
  );
}

export async function countProvisioningByStatusTwigga() {
  return countBy(await listPlatformDocs('platform/provisioning', 500), 'status');
}

export async function countSupportCasesByStatusTwigga() {
  return countBy(
    await listPlatformDocs('platform/support_cases', 500),
    'status',
  );
}

export async function countActiveSupportSessionsTwigga() {
  const now = Date.now();
  return (await listPlatformDocs('platform/support_sessions', 500)).filter(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.status) === 'active' &&
      new Date(String(r.fields.expiresAt)).getTime() > now,
  ).length;
}

export async function countFindingsBySeverityTwigga() {
  return countBy(
    await listPlatformDocs('platform/security_findings', 500),
    'severity',
    (f) => String(f.status) === 'open',
  );
}

export async function countRegistrationsSinceTwigga(since: Date) {
  const sinceIso = since.toISOString();
  return (
    await listPlatformDocs('platform/registration_applications', 500)
  ).filter(
    (r) => !r.fields.deletedAt && String(r.fields.createdAt ?? '') >= sinceIso,
  ).length;
}
