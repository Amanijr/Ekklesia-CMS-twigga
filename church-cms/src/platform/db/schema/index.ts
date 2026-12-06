/**
 * Schema barrel used for migrations and the DB client.
 * See docs/STAGE_GATES.md for stage status.
 */
export { churches, churchSettings } from '@/modules/churches/db-schema';
export {
  people,
  personContacts,
  userAccounts,
  organisationUsers,
  pinRecoveryTokens,
  memberInvites,
} from '@/modules/people/db-schema';
export {
  households,
  householdMembers,
  householdChildren,
} from '@/modules/households/db-schema';
export {
  memberships,
  membershipApplications,
  membershipDecisions,
  membershipStatusHistory,
  churchJoinRequests,
} from '@/modules/membership/db-schema';
export {
  permissions,
  roles,
  rolePermissions,
  userRoleAssignments,
} from '@/modules/access-control/db-schema';
export {
  mediaAssets,
  importJobs,
  importRowResults,
  auditEvents,
  idempotencyKeys,
  domainEventOutbox,
} from '@/modules/platform/db-schema';
export { mediaUploadSessions } from '@/modules/media/db-schema';
export {
  organisationalUnits,
  programmes,
  positions,
  appointments,
  appointmentHistory,
  delegations,
  churchCodeSequences,
} from '@/modules/organisation/db-schema';
export {
  participationRequests,
  participations,
  participationHistory,
} from '@/modules/ministries/db-schema';
export {
  eventTypes,
  events,
  eventRegistrations,
  attendanceSessions,
  attendanceRecords,
  attendanceSummaries,
  sessionQrTokens,
  attendanceDayAggregates,
  attendanceCorrectionRequests,
  absenceNotices,
} from '@/modules/events/db-schema';
export {
  accounts,
  financialYears,
  funds,
  financialAccounts,
  financeCategories,
  journals,
  journalLines,
  accountTransfers,
  accountReconciliations,
  accountReconciliationClears,
  offerings,
  pledges,
  pledgeApplications,
  pledgeFollowUps,
  expenses,
  budgets,
  budgetLines,
  projects,
  projectMedia,
  projectAssignments,
  projectCommitments,
  projectContributions,
  projectInterestRequests,
  approvalRequests,
  approvalActions,
  bankStatementImports,
  bankStatementLines,
  suppliers,
  supplierInvoices,
} from '@/modules/finance/db-schema';
export {
  messageTemplates,
  announcements,
  announcementAudiences,
  announcementReads,
  messageJobs,
  messageDeliveries,
  communicationPreferences,
  consentRecords,
} from '@/modules/messaging/db-schema';
export {
  churchVenues,
  pastoralContentAudiences,
  pastoralContentCategories,
  pastoralContentMedia,
  pastoralContentMinistryTags,
  pastoralContentSeries,
  pastoralContentTranslations,
  pastoralContentVersions,
  pastoralContents,
  pastoralSeriesItems,
  memberSpiritualBookmarks,
  memberSpiritualProgress,
  memberSpiritualReflections,
  pastoralContentReactions,
  pastoralContentComments,
  pastoralContentCommentReports,
  memberProgrammeEnrolments,
  pastoralPublicationNotices,
  pastoralPublicationReads,
  pastoralPreviewTokens,
  pastoralTemplates,
  pastoralShareEvents,
  pastoralShareRateLimits,
} from '@/modules/pastoral/db-schema';
export {
  appointmentRequests,
  meetingMinutes,
  savedReports,
  workflowNotifications,
} from '@/modules/governance/db-schema';
export {
  memberPosts,
  memberPostMedia,
  memberPostReactions,
  memberPostComments,
  memberPostReports,
  memberPostNotices,
} from '@/modules/member-posts/db-schema';
export { memberServiceRequests } from '@/modules/member-services/db-schema';
export {
  ministryPartnerships,
  partnershipDueItems,
  partnershipContributions,
} from '@/modules/partnerships/db-schema';
export {
  memberPrivateOfferingNotes,
  memberFinancialQueries,
  memberGivingStatements,
} from '@/modules/giving/db-schema';
export {
  user,
  session,
  account,
  verification,
  twoFactor,
} from '@/platform/auth/db-schema';
export {
  platformOperators,
  platformAuditEvents,
  securityFindings,
  platformMetricSnapshots,
  churchRegistrationApplications,
  churchRegistrationEvents,
  tenantProvisioningRequests,
  platformServiceAccounts,
  platformIntegrations,
  platformWebhookEvents,
  platformWebhookAttempts,
  platformSupportCases,
  platformSupportSessions,
  platformAccessReviews,
  platformBreakGlassGrants,
  platformConfig,
} from '@/modules/platform-ops/db-schema';
