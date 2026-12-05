/**
 * Members with pledges:read alone must only see their own unpaid pledges.
 * Finance operators (write / follow-up / reports) see church-wide.
 */
export function shouldScopeUnpaidPledgesToActor(perms: {
  canWrite: boolean;
  canFollowUp: boolean;
  canReadReports: boolean;
}): boolean {
  return !(perms.canWrite || perms.canFollowUp || perms.canReadReports);
}
