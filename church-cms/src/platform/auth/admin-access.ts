import type { Db } from '@/platform/db/client';
import { churchCollection } from '@/platform/db/tenant-docs';
import { twiggaGetDocument, twiggaQueryDocuments } from '@/platform/twigga/document';
import { listChurchIds } from '@/platform/twigga/platform-docs';

/**
 * Admin-dashboard access = any active role assignment whose role code is not `member`.
 * Pure member-portal users stay single-factor (PIN only).
 */
export async function userHasAdminDashboardAccess(
  db: Db,
  userAccountId: string,
  churchId?: string,
): Promise<boolean> {
  
    const churchIds = churchId ? [churchId] : await listChurchIds();
    const now = new Date();
    for (const id of churchIds) {
      const assignments = await twiggaQueryDocuments(
        churchCollection(id, 'role_assignments'),
        { limit: 500 },
      );
      for (const row of assignments) {
        if (row.fields.deletedAt) continue;
        if (String(row.fields.userAccountId) !== userAccountId) continue;
        if (String(row.fields.churchId) !== id) continue;
        const from = new Date(String(row.fields.effectiveFrom ?? 0));
        const to = row.fields.effectiveTo
          ? new Date(String(row.fields.effectiveTo))
          : null;
        if (from > now || (to !== null && to <= now)) continue;
        const role = await twiggaGetDocument(
          churchCollection(id, 'roles'),
          String(row.fields.roleId),
        );
        if (!role || role.deletedAt) continue;
        if (String(role.code) !== 'member') return true;
      }
    }
    return false;
}
