# Global System Administration V2 assessment

This source review covers the `feat/twigga-platform` working tree, including existing local changes. Implementation status describes the code present. Live provider connectivity, production deployment and recovery were outside this local review.

## Existing implementation and delivery plan

| Phase | Status | Preserve and extend |
| --- | --- | --- |
| 1. Foundation | Implemented, needs production hardening | Keep the path-based platform shell, shared Ekklesia primitives, platform session context, MFA, explicit operator permissions and structured audit. Reconcile navigation grants with API policies. Verify sensitive operations consistently enforce reauthentication and record sanitized evidence. |
| 2. Command center | Partial | Keep real overview data, alerts, search, growth and audit detail. Extend permission-scoped search and connect every metric to the records and filters that produced it. Current search uses bounded collection scans. Add indexed, paginated queries before promising exhaustive results. |
| 3. Church onboarding | Implemented, needs production hardening | Keep public registration, verification workspace, review decisions, provisioning retries and activation. Verify concurrent decisions, retry idempotency, delivery failures and activation expiry against staging. |
| 4. Identity and accounts | Partial | Keep the global account directory, account lifecycle, verification, session revocation, MFA assistance, PIN recovery and platform or tenant account invitations. Ekklesia uses PINs for account access. Extend the existing recovery workflow and verify delivery, evidence retention and privileged safeguards end to end. |
| 5. Integrations | Partial | Keep the provider catalogue, persisted test runs, webhook evidence, and replay support where an adapter exists. Add provider detail views, credential-independent status mapping, bounded tests, quotas and usage where provider APIs support them. Verify each adapter independently. |
| 6. Billing and vendor expenses | Visual empty states | Add permissioned operational records and audit for subscriptions, invoices, renewals and vendor expenses. Church finance currently covers the church's ledger. Platform operating costs and SaaS revenue require their own platform-scoped records. Payment reconciliation depends on a configured gateway. |
| 7. Infrastructure and diagnostics | Partial, architecture gaps | Keep health, job diagnostics and request correlation. The incident screens currently use support cases. Add durable incident timelines and link them to activity, jobs and request IDs. Application logs and traces require a telemetry source and retention policy. |
| 8. Communications and support | Partial | Keep notification delivery, test sends, support cases and scoped support sessions. Add a unified delivery investigation workflow with provider evidence and controlled, idempotent retries for eligible jobs. |
| 9. Content and activity | Missing global content oversight | Keep ownership, moderation and revision rules in the existing tenant content modules. Expose only authorized metadata for an explicit tenant and support case. Route any intervention through tenant-aware services and record the actor, reason and revision. Extend the audit and account timelines into the cross-domain explorer. |
| 10. Analytics and governance | Partial | Keep real growth and operational analytics, audit, findings, access reviews and configuration. Add consistent time windows, denominators and drill-downs for the domains that have durable data. Gate drill-downs with the same policies as direct access. |
| 11. Production hardening | Partial | Build on CI type checking, translation parity, lint, tests and build. Add staging checks for permission boundaries, operator actions, provider callbacks, backup restore and operational recovery. Production readiness requires observed results. |

## Architecture and risk

- Retain the Next.js modular monolith, the versioned platform API and Twigga Document DB. Platform documents live separately from church-owned paths. Global identity, active tenant membership and platform operator permissions represent different concepts.
- Reuse the existing SMS, email, invitation and account-recovery adapters. An installed integration, a successful credential probe and a successful functional run each need independent evidence.
- Expose safe projections for search, correlation and audit. Limit reusable output to the minimum needed for investigation. Apply permission checks before reading destination collections and preserve existing restricted parish data boundaries.
- Provisioning claims currently use a read followed by an unconditional write. Concurrent workers can both acquire the same request. Phase 3 needs a conditional claim or durable single-consumer queue verified against Twigga.
- Keep actions that affect accounts, provision tenants or replay work behind existing server-side policies. Verify reauthentication, evidence recording, replay idempotency and authorization on both the initial request and subsequent retries.
- Retain English and Swahili dictionaries and shared platform navigation. Release in reviewable vertical changes with an API, UI, permissions and tests where a workflow spans those layers.

## Phase 3 implementation

Provisioning stays succeeded after the tenant, administrator and invitation token hash have been saved. Application linking, the provisioned timeline entry and invitation delivery run as follow-up operations. The application timeline records whether the email provider accepted the invitation or the send failed. Provider acceptance does not establish inbox delivery. Invitation links are kept out of the worker logs.

Operators with application decision permission can replace a failed or expired activation invitation from the provisioning workspace. The action requires PIN confirmation and an audited reason. Only the original verified administrator of a pending tenant is eligible. Replacing the token hash invalidates the previous link. The timeline records provider acceptance or failure, and a one-minute interval applies between sequential reissues.

Atomic worker claims, simultaneous invitation rotation and redemption, and reconciliation of partially created tenants remain open.


## Deployment verification

The verified local build path uses `pnpm build --webpack` from `church-cms/`. The release smoke uses `BASE_URL=<preview-origin> pnpm db:smoke:openapi` and checks liveness with request ID propagation, anonymous denial on platform endpoints, and HTTP access to the API contract. `SMOKE_TIMEOUT_MS` can be increased for a cold local server. These probes make no provider calls and do not create fixtures.

Support operators can inspect pastoral and member-post metadata through their own active session linked to an open case. The response includes record ID, status and timestamps. Access is recorded in the platform audit trail. Content correction still uses church-side permissions and workflows.

Staging checks still need an isolated Twigga project and preview origin. Provider sends and recovery should use dedicated staging recipients. Restore verification needs a backup and a separate restore target. Record their observed results before production promotion.
