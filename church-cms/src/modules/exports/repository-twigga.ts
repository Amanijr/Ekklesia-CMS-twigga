import { conflict } from '@/platform/errors';
import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { twiggaQueryDocuments } from '@/platform/twigga/document';
import { EXPORT_ROW_CAP } from './constants';

/**
 * Finance exports stay fail-closed until ledger collections migrate.
 */
export function refuseUnmigratedExport(): never {
  throw conflict(
    'This export is not available on Document DB until its source collections migrate.',
  );
}

export async function exportPeopleRowsTwigga(ctx: Ctx) {
  const memberships = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'memberships'),
    { limit: EXPORT_ROW_CAP },
  );
  const people = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'people'),
    { limit: EXPORT_ROW_CAP },
  );
  const peopleById = new Map<string, Record<string, unknown>>();
  for (const row of people) {
    if (row.fields.deletedAt) continue;
    assertTenantDoc(ctx, row.fields);
    peopleById.set(String(row.fields.id), row.fields);
  }
  const out: Array<{
    personId: string;
    displayName: string;
    fullName: string | null;
    preferredLocale: string;
    directoryOptIn: boolean;
    membershipStatus: string;
    membershipType: string;
    effectiveFrom: string;
  }> = [];
  for (const row of memberships) {
    if (row.fields.deletedAt) continue;
    assertTenantDoc(ctx, row.fields);
    const person = peopleById.get(String(row.fields.personId));
    if (!person) continue;
    out.push({
      personId: String(person.id),
      displayName: String(person.displayName ?? ''),
      fullName: typeof person.fullName === 'string' ? person.fullName : null,
      preferredLocale: String(person.preferredLocale ?? 'sw'),
      directoryOptIn: person.directoryOptIn === true,
      membershipStatus: String(row.fields.status),
      membershipType: String(row.fields.membershipType ?? 'individual'),
      effectiveFrom: String(row.fields.effectiveFrom),
    });
  }
  return out
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .slice(0, EXPORT_ROW_CAP);
}

export async function exportAttendanceRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'attendance_day_aggregates'),
    { limit: EXPORT_ROW_CAP },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return r.fields;
    })
    .filter((f) => !f.deletedAt)
    .filter((f) => {
      const d = String(f.serviceDate);
      return d >= from && d <= to;
    })
    .sort((a, b) => String(a.serviceDate).localeCompare(String(b.serviceDate)))
    .map((f) => ({
      serviceDate: String(f.serviceDate),
      totalCount: Number(f.totalCount ?? 0),
      breakdown: f.breakdown ?? {},
    }));
}

export async function countPeopleExportPreviewTwigga(ctx: Ctx) {
  const memberships = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'memberships'),
    { limit: EXPORT_ROW_CAP },
  );
  return memberships.filter((m) => !m.fields.deletedAt).length;
}

export async function countAttendanceExportPreviewTwigga(
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'attendance_day_aggregates'),
    { limit: EXPORT_ROW_CAP },
  );
  return rows.filter((r) => {
    if (r.fields.deletedAt) return false;
    const d = String(r.fields.serviceDate);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }).length;
}
