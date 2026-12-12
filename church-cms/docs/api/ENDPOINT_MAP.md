# API endpoint map

Generated from `src/app/api/**/route.ts` (464 operations).

Regenerate: `pnpm openapi:generate`

| Method | Path | Tag | Auth |
|---|---|---|---|
| `GET` | `/api/v1/absence-notices` | Events & attendance | session |
| `POST` | `/api/v1/absence-notices` | Events & attendance | session |
| `GET` | `/api/v1/account-reconciliations` | Finance | session |
| `POST` | `/api/v1/account-reconciliations` | Finance | session |
| `GET` | `/api/v1/account-reconciliations/{id}` | Finance | session |
| `POST` | `/api/v1/account-reconciliations/{id}/approve` | Finance | session |
| `POST` | `/api/v1/account-reconciliations/{id}/cancel` | Finance | session |
| `PUT` | `/api/v1/account-reconciliations/{id}/clears` | Finance | session |
| `POST` | `/api/v1/account-reconciliations/{id}/complete` | Finance | session |
| `GET` | `/api/v1/account-transfers` | Finance | session |
| `POST` | `/api/v1/account-transfers` | Finance | session |
| `GET` | `/api/v1/account-transfers/{id}` | Finance | session |
| `GET` | `/api/v1/accounts` | Finance | session |
| `POST` | `/api/v1/accounts` | Finance | session |
| `GET` | `/api/v1/accounts/{id}` | Finance | session |
| `PATCH` | `/api/v1/accounts/{id}` | Finance | session |
| `GET` | `/api/v1/announcements` | Messaging | session |
| `POST` | `/api/v1/announcements` | Messaging | session |
| `GET` | `/api/v1/announcements/{id}` | Messaging | session |
| `PATCH` | `/api/v1/announcements/{id}` | Messaging | session |
| `POST` | `/api/v1/announcements/{id}/publish` | Messaging | session |
| `POST` | `/api/v1/announcements/{id}/reject` | Messaging | session |
| `POST` | `/api/v1/announcements/{id}/submit` | Messaging | session |
| `GET` | `/api/v1/announcements/unread` | Messaging | session |
| `GET` | `/api/v1/appointment-requests` | Governance | session |
| `POST` | `/api/v1/appointment-requests` | Governance | session |
| `POST` | `/api/v1/appointment-requests/{id}/decision` | Governance | session |
| `GET` | `/api/v1/appointments` | Organisation | session |
| `POST` | `/api/v1/appointments` | Organisation | session |
| `POST` | `/api/v1/appointments/{id}/end` | Organisation | session |
| `GET` | `/api/v1/appointments/{id}/history` | Organisation | session |
| `GET` | `/api/v1/approval-requests` | Finance | session |
| `GET` | `/api/v1/approval-requests/{id}` | Finance | session |
| `POST` | `/api/v1/approval-requests/{id}/cancel` | Finance | session |
| `POST` | `/api/v1/approval-requests/{id}/decision` | Finance | session |
| `GET` | `/api/v1/attendance-sessions/{id}` | Events & attendance | session |
| `POST` | `/api/v1/attendance-sessions/{id}/check-in` | Events & attendance | session |
| `POST` | `/api/v1/attendance-sessions/{id}/finalize` | Events & attendance | session |
| `POST` | `/api/v1/attendance-sessions/{id}/qr` | Events & attendance | session |
| `GET` | `/api/v1/attendance-sessions/{id}/records` | Events & attendance | session |
| `POST` | `/api/v1/attendance-sessions/{id}/records` | Events & attendance | session |
| `PUT` | `/api/v1/attendance-sessions/{id}/records` | Events & attendance | session |
| `POST` | `/api/v1/attendance-sessions/{id}/reopen` | Events & attendance | session |
| `PUT` | `/api/v1/attendance-sessions/{id}/summary` | Events & attendance | session |
| `POST` | `/api/v1/attendance/check-ins` | Events & attendance | public |
| `GET` | `/api/v1/attendance/correction-requests` | Events & attendance | session |
| `POST` | `/api/v1/attendance/correction-requests` | Events & attendance | session |
| `POST` | `/api/v1/attendance/correction-requests/{id}/resolve` | Events & attendance | session |
| `GET` | `/api/v1/attendance/family` | Events & attendance | session |
| `GET` | `/api/v1/attendance/me` | Events & attendance | session |
| `GET` | `/api/v1/attendance/stats/leadership` | Events & attendance | session |
| `GET` | `/api/v1/audit-events` | Access & ops | session |
| `POST` | `/api/v1/auth/active-church` | Auth | session |
| `POST` | `/api/v1/auth/change-pin` | Auth | session |
| `POST` | `/api/v1/auth/login` | Auth | public |
| `POST` | `/api/v1/auth/logout` | Auth | public |
| `GET` | `/api/v1/auth/me` | Auth | session |
| `POST` | `/api/v1/auth/mfa/send-otp` | Auth | public |
| `POST` | `/api/v1/auth/mfa/verify` | Auth | public |
| `DELETE` | `/api/v1/auth/sessions` | Auth | session |
| `GET` | `/api/v1/auth/sessions` | Auth | session |
| `DELETE` | `/api/v1/auth/sessions/{id}` | Auth | session |
| `POST` | `/api/v1/bank-statement-imports` | Other | session |
| `GET` | `/api/v1/bank-statement-imports/{id}` | Other | session |
| `GET` | `/api/v1/budgets` | Finance | session |
| `POST` | `/api/v1/budgets` | Finance | session |
| `GET` | `/api/v1/budgets/{id}` | Finance | session |
| `POST` | `/api/v1/budgets/{id}/submit` | Finance | session |
| `GET` | `/api/v1/church/venues` | Access & ops | session |
| `POST` | `/api/v1/church/venues` | Access & ops | session |
| `PATCH` | `/api/v1/church/venues/{id}` | Access & ops | session |
| `GET` | `/api/v1/churches/current` | Access & ops | session |
| `PATCH` | `/api/v1/churches/current` | Access & ops | session |
| `GET` | `/api/v1/churches/current/settings` | Access & ops | session |
| `PATCH` | `/api/v1/churches/current/settings` | Access & ops | session |
| `GET` | `/api/v1/communication-preferences/me` | Messaging | session |
| `PUT` | `/api/v1/communication-preferences/me` | Messaging | session |
| `GET` | `/api/v1/delegations` | Organisation | session |
| `POST` | `/api/v1/delegations` | Organisation | session |
| `POST` | `/api/v1/delegations/{id}/revoke` | Organisation | session |
| `GET` | `/api/v1/directory` | People | session |
| `GET` | `/api/v1/event-types` | Events & attendance | session |
| `POST` | `/api/v1/event-types` | Events & attendance | session |
| `GET` | `/api/v1/events` | Events & attendance | session |
| `POST` | `/api/v1/events` | Events & attendance | session |
| `GET` | `/api/v1/events/{id}` | Events & attendance | session |
| `PATCH` | `/api/v1/events/{id}` | Events & attendance | session |
| `GET` | `/api/v1/events/{id}/attendance-sessions` | Events & attendance | session |
| `POST` | `/api/v1/events/{id}/attendance-sessions` | Events & attendance | session |
| `GET` | `/api/v1/events/{id}/registrations` | Events & attendance | session |
| `POST` | `/api/v1/events/{id}/registrations` | Events & attendance | session |
| `DELETE` | `/api/v1/events/{id}/registrations/me` | Events & attendance | session |
| `GET` | `/api/v1/expenses` | Finance | session |
| `POST` | `/api/v1/expenses` | Finance | session |
| `PATCH` | `/api/v1/expenses/{id}` | Finance | session |
| `POST` | `/api/v1/expenses/{id}/pay` | Finance | session |
| `POST` | `/api/v1/expenses/{id}/post` | Finance | session |
| `POST` | `/api/v1/expenses/{id}/submit` | Finance | session |
| `POST` | `/api/v1/exports` | Access & ops | session |
| `GET` | `/api/v1/finance-categories` | Other | session |
| `POST` | `/api/v1/finance-categories` | Other | session |
| `GET` | `/api/v1/finance-categories/{id}` | Other | session |
| `PATCH` | `/api/v1/finance-categories/{id}` | Other | session |
| `GET` | `/api/v1/finance/aid-requests` | Other | session |
| `POST` | `/api/v1/finance/aid-requests/{id}/complete` | Other | session |
| `POST` | `/api/v1/finance/aid-requests/{id}/start-expense` | Other | session |
| `GET` | `/api/v1/finance/approval-caps` | Finance | session |
| `PATCH` | `/api/v1/finance/approval-caps` | Finance | session |
| `GET` | `/api/v1/finance/giving-queries` | Other | session |
| `POST` | `/api/v1/finance/giving-queries/{id}/decide` | Other | session |
| `GET` | `/api/v1/finance/overview` | Other | session |
| `POST` | `/api/v1/finance/seed-makeup` | Other | session |
| `GET` | `/api/v1/financial-accounts` | Finance | session |
| `POST` | `/api/v1/financial-accounts` | Finance | session |
| `GET` | `/api/v1/financial-accounts/{id}` | Finance | session |
| `PATCH` | `/api/v1/financial-accounts/{id}` | Finance | session |
| `GET` | `/api/v1/financial-years` | Finance | session |
| `POST` | `/api/v1/financial-years` | Finance | session |
| `POST` | `/api/v1/financial-years/{id}/close` | Finance | session |
| `GET` | `/api/v1/funds` | Finance | session |
| `POST` | `/api/v1/funds` | Finance | session |
| `GET` | `/api/v1/funds/{id}` | Finance | session |
| `PATCH` | `/api/v1/funds/{id}` | Finance | session |
| `GET` | `/api/v1/households` | People | session |
| `POST` | `/api/v1/households` | People | session |
| `GET` | `/api/v1/households/{id}` | People | session |
| `PATCH` | `/api/v1/households/{id}` | People | session |
| `POST` | `/api/v1/households/{id}/children` | People | session |
| `POST` | `/api/v1/households/{id}/members` | People | session |
| `GET` | `/api/v1/imports/{id}` | Access & ops | session |
| `POST` | `/api/v1/imports/{id}/commit` | Access & ops | session |
| `GET` | `/api/v1/imports/{id}/preview` | Access & ops | session |
| `POST` | `/api/v1/imports/{id}/validate` | Access & ops | session |
| `POST` | `/api/v1/imports/members` | Access & ops | session |
| `GET` | `/api/v1/join-requests` | Other | session |
| `POST` | `/api/v1/join-requests/{id}/decision` | Other | session |
| `GET` | `/api/v1/journals` | Finance | session |
| `POST` | `/api/v1/journals` | Finance | session |
| `GET` | `/api/v1/journals/{id}` | Finance | session |
| `POST` | `/api/v1/journals/{id}/post` | Finance | session |
| `POST` | `/api/v1/journals/{id}/reverse` | Finance | session |
| `POST` | `/api/v1/leadership-invites` | Other | session |
| `GET` | `/api/v1/media/{id}` | Access & ops | session |
| `GET` | `/api/v1/media/{id}/content` | Access & ops | session |
| `POST` | `/api/v1/media/uploads` | Access & ops | session |
| `GET` | `/api/v1/meeting-minutes` | Governance | session |
| `POST` | `/api/v1/meeting-minutes` | Governance | session |
| `POST` | `/api/v1/member-posts/{id}/approve` | Other | session |
| `POST` | `/api/v1/member-posts/{id}/decline` | Other | session |
| `POST` | `/api/v1/member-posts/{id}/remove` | Other | session |
| `GET` | `/api/v1/member-posts/pending` | Other | session |
| `GET` | `/api/v1/member-posts/reports` | Governance | session |
| `POST` | `/api/v1/member-posts/reports/{id}` | Governance | session |
| `GET` | `/api/v1/member-posts/settings` | Other | session |
| `PATCH` | `/api/v1/member-posts/settings` | Other | session |
| `GET` | `/api/v1/member/church` | Access & ops | session |
| `GET` | `/api/v1/member/feed` | Other | session |
| `GET` | `/api/v1/member/giving/gifts` | Other | session |
| `GET` | `/api/v1/member/giving/private-notes` | Other | session |
| `POST` | `/api/v1/member/giving/private-notes` | Other | session |
| `DELETE` | `/api/v1/member/giving/private-notes/{id}` | Other | session |
| `PATCH` | `/api/v1/member/giving/private-notes/{id}` | Other | session |
| `GET` | `/api/v1/member/giving/queries` | Other | session |
| `POST` | `/api/v1/member/giving/queries` | Other | session |
| `GET` | `/api/v1/member/giving/statements` | Other | session |
| `POST` | `/api/v1/member/giving/statements` | Other | session |
| `GET` | `/api/v1/member/giving/statements/{id}` | Other | session |
| `GET` | `/api/v1/member/giving/statements/{id}/pdf` | Other | session |
| `GET` | `/api/v1/member/giving/statements/preview` | Other | session |
| `GET` | `/api/v1/member/home` | Other | session |
| `GET` | `/api/v1/member/pastoral/contents/{id}` | Other | session |
| `GET` | `/api/v1/member/pastoral/contents/{id}/activity` | Other | session |
| `PUT` | `/api/v1/member/pastoral/contents/{id}/activity` | Other | session |
| `DELETE` | `/api/v1/member/pastoral/contents/{id}/bookmark` | Other | session |
| `POST` | `/api/v1/member/pastoral/contents/{id}/bookmark` | Other | session |
| `GET` | `/api/v1/member/pastoral/contents/{id}/comments` | Other | session |
| `POST` | `/api/v1/member/pastoral/contents/{id}/comments` | Other | session |
| `DELETE` | `/api/v1/member/pastoral/contents/{id}/comments/{commentId}` | Other | session |
| `PATCH` | `/api/v1/member/pastoral/contents/{id}/comments/{commentId}` | Other | session |
| `POST` | `/api/v1/member/pastoral/contents/{id}/comments/{commentId}/report` | Governance | session |
| `DELETE` | `/api/v1/member/pastoral/contents/{id}/reactions` | Other | session |
| `PUT` | `/api/v1/member/pastoral/contents/{id}/reactions` | Other | session |
| `PUT` | `/api/v1/member/pastoral/contents/{id}/reflection` | Other | session |
| `GET` | `/api/v1/member/pastoral/contents/{id}/share-context` | Other | session |
| `POST` | `/api/v1/member/pastoral/contents/{id}/share-events` | Other | session |
| `GET` | `/api/v1/member/pastoral/contents/{id}/share-link` | Other | session |
| `GET` | `/api/v1/member/pastoral/notices` | Other | session |
| `POST` | `/api/v1/member/pastoral/notices/{id}/read` | Other | session |
| `GET` | `/api/v1/member/pastoral/programmes` | Other | session |
| `GET` | `/api/v1/member/pastoral/programmes/{id}` | Other | session |
| `POST` | `/api/v1/member/pastoral/programmes/{id}/enrol` | Other | session |
| `POST` | `/api/v1/member/pastoral/programmes/{id}/progress` | Other | session |
| `POST` | `/api/v1/member/pastoral/programmes/{id}/withdraw` | Other | session |
| `GET` | `/api/v1/member/posts` | Other | session |
| `POST` | `/api/v1/member/posts` | Other | session |
| `DELETE` | `/api/v1/member/posts/{id}` | Other | session |
| `GET` | `/api/v1/member/posts/{id}` | Other | session |
| `PATCH` | `/api/v1/member/posts/{id}` | Other | session |
| `GET` | `/api/v1/member/posts/{id}/comments` | Other | session |
| `POST` | `/api/v1/member/posts/{id}/comments` | Other | session |
| `DELETE` | `/api/v1/member/posts/{id}/comments/{commentId}` | Other | session |
| `GET` | `/api/v1/member/posts/{id}/engagement` | Other | session |
| `DELETE` | `/api/v1/member/posts/{id}/reactions` | Other | session |
| `PUT` | `/api/v1/member/posts/{id}/reactions` | Other | session |
| `POST` | `/api/v1/member/posts/{id}/report` | Governance | session |
| `GET` | `/api/v1/member/posts/eligibility` | Other | session |
| `GET` | `/api/v1/member/posts/notices` | Other | session |
| `POST` | `/api/v1/member/posts/notices/{id}/read` | Other | session |
| `GET` | `/api/v1/member/service-requests` | Other | session |
| `POST` | `/api/v1/member/service-requests` | Other | session |
| `GET` | `/api/v1/member/service-requests/{id}/calendar` | Other | session |
| `POST` | `/api/v1/member/service-requests/{id}/cancel` | Other | session |
| `POST` | `/api/v1/member/service-requests/{id}/pick-slot` | Other | session |
| `GET` | `/api/v1/member/services` | Other | session |
| `GET` | `/api/v1/member/spiritual-growth` | Other | session |
| `GET` | `/api/v1/member/spiritual-growth/library` | Other | session |
| `GET` | `/api/v1/membership-applications` | Membership | session |
| `POST` | `/api/v1/membership-applications` | Membership | session |
| `POST` | `/api/v1/membership-applications/{id}/decision` | Membership | session |
| `GET` | `/api/v1/memberships` | Membership | session |
| `POST` | `/api/v1/memberships` | Membership | session |
| `GET` | `/api/v1/memberships/{id}` | Membership | session |
| `PATCH` | `/api/v1/memberships/{id}` | Membership | session |
| `POST` | `/api/v1/memberships/{id}/status` | Membership | session |
| `GET` | `/api/v1/memberships/{id}/status-history` | Membership | session |
| `GET` | `/api/v1/memberships/me` | Membership | session |
| `GET` | `/api/v1/message-jobs` | Messaging | session |
| `POST` | `/api/v1/message-jobs` | Messaging | session |
| `GET` | `/api/v1/message-jobs/{id}` | Messaging | session |
| `GET` | `/api/v1/message-jobs/{id}/deliveries` | Messaging | session |
| `POST` | `/api/v1/message-jobs/{id}/dispatch` | Messaging | session |
| `GET` | `/api/v1/message-templates` | Messaging | session |
| `POST` | `/api/v1/message-templates` | Messaging | session |
| `GET` | `/api/v1/message-templates/{id}` | Messaging | session |
| `PATCH` | `/api/v1/message-templates/{id}` | Messaging | session |
| `GET` | `/api/v1/offerings` | Finance | session |
| `POST` | `/api/v1/offerings` | Finance | session |
| `PATCH` | `/api/v1/offerings/{id}` | Finance | session |
| `POST` | `/api/v1/offerings/{id}/post` | Finance | session |
| `POST` | `/api/v1/offerings/{id}/reject` | Finance | session |
| `POST` | `/api/v1/offerings/{id}/verify` | Finance | session |
| `GET` | `/api/v1/offerings/summary` | Finance | session |
| `GET` | `/api/v1/onboarding` | Other | session |
| `POST` | `/api/v1/onboarding` | Other | session |
| `GET` | `/api/v1/organisation-users` | Other | session |
| `GET` | `/api/v1/organisation-users/{userAccountId}/access` | Other | session |
| `GET` | `/api/v1/organisational-units` | Organisation | session |
| `POST` | `/api/v1/organisational-units` | Organisation | session |
| `GET` | `/api/v1/organisational-units/{id}` | Organisation | session |
| `PATCH` | `/api/v1/organisational-units/{id}` | Organisation | session |
| `GET` | `/api/v1/organisational-units/{id}/access-impact` | Organisation | session |
| `GET` | `/api/v1/organisational-units/{id}/participations` | Organisation | session |
| `POST` | `/api/v1/organisational-units/{id}/participations` | Organisation | session |
| `GET` | `/api/v1/organisational-units/{id}/programmes` | Organisation | session |
| `POST` | `/api/v1/organisational-units/{id}/programmes` | Organisation | session |
| `GET` | `/api/v1/participation-requests` | Ministries | session |
| `POST` | `/api/v1/participation-requests` | Ministries | session |
| `POST` | `/api/v1/participation-requests/{id}/decision` | Ministries | session |
| `GET` | `/api/v1/participation-requests/me` | Ministries | session |
| `POST` | `/api/v1/participations/{id}/end` | Ministries | session |
| `GET` | `/api/v1/partnerships` | Other | session |
| `POST` | `/api/v1/partnerships` | Other | session |
| `GET` | `/api/v1/partnerships/{id}/contributions` | Other | session |
| `POST` | `/api/v1/partnerships/{id}/contributions` | Other | session |
| `POST` | `/api/v1/partnerships/{id}/decide` | Other | session |
| `GET` | `/api/v1/partnerships/{id}/due-items` | Other | session |
| `POST` | `/api/v1/partnerships/{id}/due-items` | Other | session |
| `POST` | `/api/v1/partnerships/{id}/status` | Other | session |
| `GET` | `/api/v1/partnerships/aggregates` | Other | session |
| `POST` | `/api/v1/partnerships/contributions/{id}/decide` | Other | session |
| `GET` | `/api/v1/partnerships/contributions/pending` | Other | session |
| `GET` | `/api/v1/pastoral/analytics` | Other | session |
| `GET` | `/api/v1/pastoral/contents` | Other | session |
| `POST` | `/api/v1/pastoral/contents` | Other | session |
| `DELETE` | `/api/v1/pastoral/contents/{id}` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}` | Other | session |
| `PATCH` | `/api/v1/pastoral/contents/{id}` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/duplicate` | Other | session |
| `PATCH` | `/api/v1/pastoral/contents/{id}/live` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/preflight` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}/preview-dto` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}/preview-links` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/preview-links` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/publish` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}/reach` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/reject` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/schedule` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/submit` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/unpublish` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}/versions` | Other | session |
| `GET` | `/api/v1/pastoral/contents/{id}/versions/{versionId}/diff/{b}` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/versions/{versionId}/restore` | Other | session |
| `POST` | `/api/v1/pastoral/contents/{id}/withdraw` | Other | session |
| `POST` | `/api/v1/pastoral/contents/from-uploads` | Other | session |
| `GET` | `/api/v1/pastoral/media` | Access & ops | session |
| `POST` | `/api/v1/pastoral/media/upload-sessions` | Access & ops | session |
| `GET` | `/api/v1/pastoral/media/upload-sessions/{id}` | Access & ops | session |
| `PUT` | `/api/v1/pastoral/media/upload-sessions/{id}/chunks/{index}` | Access & ops | session |
| `POST` | `/api/v1/pastoral/media/upload-sessions/{id}/complete` | Access & ops | session |
| `POST` | `/api/v1/pastoral/media/uploads` | Access & ops | session |
| `POST` | `/api/v1/pastoral/moderation/comments/{id}` | Other | session |
| `GET` | `/api/v1/pastoral/moderation/reports` | Governance | session |
| `POST` | `/api/v1/pastoral/moderation/reports/{id}` | Governance | session |
| `DELETE` | `/api/v1/pastoral/preview-links/{linkId}` | Other | session |
| `GET` | `/api/v1/pastoral/preview/{token}` | Other | session |
| `GET` | `/api/v1/pastoral/programmes` | Other | session |
| `POST` | `/api/v1/pastoral/programmes` | Other | session |
| `GET` | `/api/v1/pastoral/programmes/{id}` | Other | session |
| `PATCH` | `/api/v1/pastoral/programmes/{id}` | Other | session |
| `POST` | `/api/v1/pastoral/programmes/{id}/archive` | Other | session |
| `POST` | `/api/v1/pastoral/programmes/{id}/publish` | Other | session |
| `GET` | `/api/v1/pastoral/service-requests` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/acknowledge` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/approve` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/complete` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/decline` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/department-decide` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/mark-presented` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/mark-ready` | Other | session |
| `POST` | `/api/v1/pastoral/service-requests/{id}/offer` | Other | session |
| `GET` | `/api/v1/pastoral/templates` | Other | session |
| `POST` | `/api/v1/pastoral/templates` | Other | session |
| `DELETE` | `/api/v1/pastoral/templates/{id}` | Other | session |
| `PATCH` | `/api/v1/pastoral/templates/{id}` | Other | session |
| `GET` | `/api/v1/pastoral/templates/builtins/{id}/apply` | Other | session |
| `GET` | `/api/v1/people` | People | session |
| `POST` | `/api/v1/people` | People | session |
| `GET` | `/api/v1/people/{id}` | People | session |
| `PATCH` | `/api/v1/people/{id}` | People | session |
| `POST` | `/api/v1/people/{id}/contacts` | People | session |
| `POST` | `/api/v1/people/{id}/invite` | People | session |
| `POST` | `/api/v1/people/{id}/reset-pin` | People | session |
| `GET` | `/api/v1/people/me` | People | session |
| `PATCH` | `/api/v1/people/me` | People | session |
| `GET` | `/api/v1/people/me/affiliations` | People | session |
| `GET` | `/api/v1/permissions` | Other | session |
| `GET` | `/api/v1/platform/access-reviews` | Platform | platform |
| `POST` | `/api/v1/platform/access-reviews` | Platform | platform |
| `POST` | `/api/v1/platform/access-reviews/{id}/complete` | Platform | platform |
| `GET` | `/api/v1/platform/access/summary` | Platform | platform |
| `GET` | `/api/v1/platform/accounts/churches` | Platform | platform |
| `GET` | `/api/v1/platform/analytics` | Platform | platform |
| `GET` | `/api/v1/platform/applications` | Platform | platform |
| `GET` | `/api/v1/platform/applications/{id}` | Platform | platform |
| `POST` | `/api/v1/platform/applications/{id}/assign` | Platform | platform |
| `POST` | `/api/v1/platform/applications/{id}/decide` | Platform | platform |
| `POST` | `/api/v1/platform/applications/{id}/kyc` | Platform | platform |
| `GET` | `/api/v1/platform/audit-events` | Platform | platform |
| `GET` | `/api/v1/platform/audit-events/{id}` | Platform | platform |
| `POST` | `/api/v1/platform/audit-events/purge` | Platform | platform |
| `GET` | `/api/v1/platform/break-glass` | Platform | platform |
| `POST` | `/api/v1/platform/break-glass` | Platform | platform |
| `POST` | `/api/v1/platform/break-glass/{id}/revoke` | Platform | platform |
| `GET` | `/api/v1/platform/churches` | Platform | platform |
| `POST` | `/api/v1/platform/churches` | Platform | platform |
| `GET` | `/api/v1/platform/churches/{id}` | Platform | platform |
| `POST` | `/api/v1/platform/churches/{id}/apply-template` | Platform | platform |
| `PATCH` | `/api/v1/platform/churches/{id}/lifecycle` | Platform | platform |
| `GET` | `/api/v1/platform/config` | Platform | platform |
| `PATCH` | `/api/v1/platform/config` | Platform | platform |
| `GET` | `/api/v1/platform/config/status` | Platform | platform |
| `GET` | `/api/v1/platform/config/tenants` | Platform | platform |
| `GET` | `/api/v1/platform/growth` | Platform | platform |
| `GET` | `/api/v1/platform/health` | Platform | platform |
| `GET` | `/api/v1/platform/integrations` | Platform | platform |
| `GET` | `/api/v1/platform/integrations/webhooks` | Platform | platform |
| `GET` | `/api/v1/platform/integrations/webhooks/{id}` | Platform | platform |
| `POST` | `/api/v1/platform/integrations/webhooks/{id}/replay` | Platform | platform |
| `GET` | `/api/v1/platform/me` | Platform | platform |
| `GET` | `/api/v1/platform/messaging` | Platform | platform |
| `GET` | `/api/v1/platform/messaging/deliveries` | Platform | platform |
| `GET` | `/api/v1/platform/messaging/notifications` | Platform | platform |
| `POST` | `/api/v1/platform/messaging/test` | Platform | platform |
| `POST` | `/api/v1/platform/metrics/snapshot` | Platform | platform |
| `GET` | `/api/v1/platform/monitoring` | Platform | platform |
| `GET` | `/api/v1/platform/monitoring/correlate` | Platform | platform |
| `GET` | `/api/v1/platform/monitoring/jobs` | Platform | platform |
| `GET` | `/api/v1/platform/notifications` | Platform | platform |
| `GET` | `/api/v1/platform/operators` | Platform | platform |
| `POST` | `/api/v1/platform/operators` | Platform | platform |
| `GET` | `/api/v1/platform/operators/{id}` | Platform | platform |
| `PATCH` | `/api/v1/platform/operators/{id}` | Platform | platform |
| `POST` | `/api/v1/platform/operators/{id}/revoke-sessions` | Platform | platform |
| `GET` | `/api/v1/platform/overview` | Platform | platform |
| `POST` | `/api/v1/platform/provisioning/{id}/admin-invite` | Platform | platform |
| `POST` | `/api/v1/platform/provisioning/{id}/retry` | Platform | platform |
| `POST` | `/api/v1/platform/reauth` | Platform | platform |
| `GET` | `/api/v1/platform/search` | Platform | platform |
| `GET` | `/api/v1/platform/security-findings` | Platform | platform |
| `POST` | `/api/v1/platform/security-findings` | Platform | platform |
| `PATCH` | `/api/v1/platform/security-findings/{id}` | Platform | platform |
| `GET` | `/api/v1/platform/service-accounts` | Platform | platform |
| `POST` | `/api/v1/platform/service-accounts` | Platform | platform |
| `POST` | `/api/v1/platform/service-accounts/{id}/revoke` | Platform | platform |
| `POST` | `/api/v1/platform/service-accounts/{id}/rotate` | Platform | platform |
| `GET` | `/api/v1/platform/sessions` | Platform | platform |
| `GET` | `/api/v1/platform/support/cases` | Platform | platform |
| `POST` | `/api/v1/platform/support/cases` | Platform | platform |
| `GET` | `/api/v1/platform/support/cases/{id}` | Platform | platform |
| `PATCH` | `/api/v1/platform/support/cases/{id}` | Platform | platform |
| `GET` | `/api/v1/platform/support/content` | Platform | platform |
| `GET` | `/api/v1/platform/support/sessions` | Platform | platform |
| `POST` | `/api/v1/platform/support/sessions` | Platform | platform |
| `POST` | `/api/v1/platform/support/sessions/{id}/revoke` | Platform | platform |
| `GET` | `/api/v1/platform/tenants/{id}/accounts` | Platform | platform |
| `PATCH` | `/api/v1/platform/tenants/{id}/accounts/{userAccountId}` | Platform | platform |
| `POST` | `/api/v1/platform/tenants/{id}/accounts/{userAccountId}/revoke-sessions` | Platform | platform |
| `POST` | `/api/v1/platform/tenants/{id}/enter` | Platform | platform |
| `GET` | `/api/v1/pledges` | Finance | session |
| `POST` | `/api/v1/pledges` | Finance | session |
| `POST` | `/api/v1/pledges/{id}/applications` | Finance | session |
| `POST` | `/api/v1/pledges/{id}/follow-ups` | Finance | session |
| `GET` | `/api/v1/pledges/unpaid` | Finance | session |
| `GET` | `/api/v1/positions` | Organisation | session |
| `POST` | `/api/v1/positions` | Organisation | session |
| `GET` | `/api/v1/positions/{id}` | Organisation | session |
| `PATCH` | `/api/v1/positions/{id}` | Organisation | session |
| `PATCH` | `/api/v1/programmes/{id}` | Other | session |
| `GET` | `/api/v1/projects` | Finance | session |
| `POST` | `/api/v1/projects` | Finance | session |
| `GET` | `/api/v1/projects/{id}` | Finance | session |
| `PATCH` | `/api/v1/projects/{id}` | Finance | session |
| `POST` | `/api/v1/projects/{id}/assignments` | Finance | session |
| `POST` | `/api/v1/projects/{id}/close` | Finance | session |
| `POST` | `/api/v1/projects/{id}/commitments` | Finance | session |
| `POST` | `/api/v1/projects/{id}/contributions` | Finance | session |
| `POST` | `/api/v1/projects/{id}/interest` | Finance | session |
| `POST` | `/api/v1/projects/{id}/submit` | Finance | session |
| `POST` | `/api/v1/projects/contributions/{id}/decision` | Finance | session |
| `POST` | `/api/v1/projects/interest-requests/{id}/decision` | Finance | session |
| `POST` | `/api/v1/public/admin-invites/accept` | Other | public |
| `POST` | `/api/v1/public/church-registrations` | Access & ops | public |
| `GET` | `/api/v1/public/church-registrations/{id}` | Access & ops | public |
| `POST` | `/api/v1/public/church-registrations/verify-email` | Access & ops | public |
| `GET` | `/api/v1/public/churches` | Access & ops | public |
| `POST` | `/api/v1/public/join-requests` | Other | public |
| `GET` | `/api/v1/public/join-requests/{id}` | Other | public |
| `POST` | `/api/v1/public/member-invites/accept` | Other | public |
| `POST` | `/api/v1/public/member-invites/peek` | Other | public |
| `GET` | `/api/v1/public/pastoral/share-og-image/{contentId}` | Other | public |
| `POST` | `/api/v1/public/pin-recovery/confirm` | Other | public |
| `POST` | `/api/v1/public/pin-recovery/request` | Other | public |
| `GET` | `/api/v1/reports` | Governance | session |
| `GET` | `/api/v1/reports/{reportId}` | Governance | session |
| `GET` | `/api/v1/role-assignments` | Access & ops | session |
| `POST` | `/api/v1/role-assignments` | Access & ops | session |
| `DELETE` | `/api/v1/role-assignments/{id}` | Access & ops | session |
| `GET` | `/api/v1/role-templates` | Access & ops | session |
| `GET` | `/api/v1/roles` | Access & ops | session |
| `POST` | `/api/v1/roles` | Access & ops | session |
| `DELETE` | `/api/v1/roles/{id}` | Access & ops | session |
| `GET` | `/api/v1/roles/{id}` | Access & ops | session |
| `PATCH` | `/api/v1/roles/{id}` | Access & ops | session |
| `POST` | `/api/v1/roles/{id}/duplicate` | Access & ops | session |
| `PUT` | `/api/v1/roles/{id}/permissions` | Access & ops | session |
| `POST` | `/api/v1/roles/apply-templates` | Access & ops | session |
| `POST` | `/api/v1/roles/compare-templates` | Access & ops | session |
| `GET` | `/api/v1/saved-reports` | Governance | session |
| `POST` | `/api/v1/saved-reports` | Governance | session |
| `POST` | `/api/v1/saved-reports/{id}/run` | Governance | session |
| `GET` | `/api/v1/supplier-invoices` | Other | session |
| `POST` | `/api/v1/supplier-invoices` | Other | session |
| `GET` | `/api/v1/suppliers` | Other | session |
| `POST` | `/api/v1/suppliers` | Other | session |
| `GET` | `/api/v1/workflow-notifications` | Other | session |
| `POST` | `/api/v1/workflow-notifications/read` | Other | session |
