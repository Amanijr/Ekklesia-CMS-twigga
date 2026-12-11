# Platform operations gap analysis

Audit of the existing System Administration console (`/platform`) against the Global SaaS Platform Operations Center specification. Working modules are preserved. This note records what is already live, what is partial, and what is still missing.

## Existing foundation

The platform console is a permission-aware Next.js area under `/platform`, backed by `/api/v1/platform/*` and `src/modules/platform-ops`. Authentication is PIN plus MFA. Platform permissions are separate from church roles. Tenant data stays under `churches/{churchId}/…`.

| Area | Status | Notes |
| --- | --- | --- |
| Overview | Partial | Live aggregates. Several metrics do not open the underlying records. |
| Search | Partial | Churches, accounts, findings, audit, and support cases. Account hits previously landed on the access list. |
| Churches | Implemented | Directory, create, lifecycle, audited enter-tenant. |
| Application verification | Implemented | Public registration, KYC, approve/reject, provisioning, activation invite. |
| Accounts and access | Partial | Operators, per-church technical accounts, service accounts, sessions. No global directory or account workspace. |
| Messaging | Partial | Delivery evidence and PIN-gated test sends. Failed deliveries are not retried from the console. |
| Integrations | Partial | Catalogue health from evidence, webhook inspect and replay. No per-provider test workspace beyond messaging tests. |
| Monitoring | Partial | Database probe, jobs, correlation. Application log store is not configured. |
| Incidents and support | Partial | Cases, acknowledge, resolve, controlled tenant sessions. |
| Security and audit | Implemented | Findings, access reviews, break-glass, searchable audit. Platform admins can purge audit with PIN and typed confirmation. |
| Growth and analytics | Partial | Aggregates only. No row-level drill-down. |
| Configuration and settings | Implemented | Global defaults, flags, support-session policy. Billing is explicitly deferred. |

## Missing operational departments

- Global account directory and individual account workspaces.
- Manual verification assistance and operator-initiated PIN recovery.
- Freeze, pending deletion, and soft delete with confirmation.
- Church subscription billing, invoices, and entitlements. No billing records exist.
- Vendor subscriptions and operating expenses.
- Platform content metadata oversight.
- Subscription and vendor analytics.

## Security notes

Platform account APIs do not return OTP values, PIN hashes, or session tokens. Service-account secrets and church-create PINs are shown once to the operator who created them. MFA recovery remains a controlled process. Ordinary operators must not receive authentication secrets.

## Implementation order

1. Preserve the existing console and add account operations on top of `identity/user_accounts`.
2. Make command-center metrics open the matching records.
3. Keep billing, vendor expenses, and content correction unavailable until those records exist, rather than showing invented figures.
