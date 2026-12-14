import type { Ctx } from '@/platform/auth';
import { notFound } from '@/platform/errors';
import { ensureChurchQueryIndexes } from '@/platform/twigga/indexes';
import { listEvents } from '@/modules/events';
import { listOfferings } from '@/modules/finance';
import { listApprovalRequests } from '@/modules/governance';
import { listMemberships } from '@/modules/membership';
import { listOrganisationalUnits } from '@/modules/organisation';
import { listPeople } from '@/modules/people';

function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Single GET for the staff dashboard — KPI counts + short lists.
 * Missing permissions become null counts (same as the old 6-call client).
 */
export async function getAdminHomeDashboard(ctx: Ctx) {
  if (!ctx.churchId) throw notFound();
  void ensureChurchQueryIndexes(ctx.churchId);

  const results = await Promise.allSettled([
    listPeople(ctx, { limit: 1 }),
    listMemberships(ctx, { status: 'active', limit: 20 }),
    listOrganisationalUnits(ctx, { limit: 100 }),
    listApprovalRequests(ctx, { status: 'pending', limit: 5 }),
    listEvents(ctx, { from: todayIso(), limit: 5 }),
    listOfferings(ctx, { limit: 30 }),
  ]);

  const [
    peopleRes,
    membersRes,
    unitsRes,
    approvalsRes,
    eventsRes,
    offeringsRes,
  ] = results;

  const people =
    peopleRes.status === 'fulfilled' ? peopleRes.value.data.length : null;
  const peopleMore =
    peopleRes.status === 'fulfilled'
      ? Boolean(peopleRes.value.meta.hasMore)
      : false;
  const members =
    membersRes.status === 'fulfilled' ? membersRes.value.data.length : null;
  const membersMore =
    membersRes.status === 'fulfilled'
      ? Boolean(membersRes.value.meta.hasMore)
      : false;
  const ministries =
    unitsRes.status === 'fulfilled' ? unitsRes.value.data.length : null;

  const approvals =
    approvalsRes.status === 'fulfilled' ? approvalsRes.value.data : [];
  const upcoming = eventsRes.status === 'fulfilled' ? eventsRes.value.data : [];
  const offerings =
    offeringsRes.status === 'fulfilled' ? offeringsRes.value.data : [];

  const offeringRows: Array<{ currency?: string; amountMinor?: number }> =
    offerings;
  const firstOffering = offeringRows[0];
  const offeringsTotalMinor = offeringRows.reduce(
    (sum: number, row: { amountMinor?: number }) =>
      sum + (row.amountMinor ?? 0),
    0,
  );

  return {
    counts: {
      people,
      peopleMore,
      members,
      membersMore,
      ministries,
      pendingApprovals: approvalsRes.status === 'fulfilled' ? approvals.length : null,
      upcomingEvents: eventsRes.status === 'fulfilled' ? upcoming.length : null,
      offeringsTotalMinor:
        offeringsRes.status === 'fulfilled' ? offeringsTotalMinor : null,
      offeringsCurrency: firstOffering?.currency ?? 'TZS',
    },
    upcoming,
    approvals,
  };
}
