# ADR-0005 — Twigga as platform infrastructure

**Status:** Accepted. Runtime defaults are Twigga for auth, Document DB, and object storage.
**Date:** 2026-04-10  
**Supersedes direction in:** ADR-0001 (Neon/Vercel hosting assumptions), ADR-0002 (Better Auth as final IdP) — product contracts remain; adapters change.

## Context

Ekklesia previously ran as a modular Next.js monolith on Neon Postgres + Better Auth + local `.data/media`. The product goal was full deployment onto BongoCloud Twigga (Auth, Document DB, Object Storage, Hosting) for project `ekklessia-cms`, **without** abandoning:

- thin `/api/v1` + `Ctx`-first services + repositories
- multi-tenant `churchId` isolation (404 cross-tenant)
- phone/PIN login, admin OTP MFA, `activeChurchId`
- all domain modules (including finance)

Twigga Document DB is NoSQL; Better Auth’s Drizzle adapter and Neon RLS do not map 1:1.

## Decision

1. **Swap only platform seams:** `platform/db`, `platform/auth`, media blob I/O. Modules keep service APIs and OpenAPI contracts.
2. **Provider flags:** `STORAGE_PROVIDER`, `AUTH_PROVIDER`, and `DB_PROVIDER` default to Twigga. Legacy values remain named for an intentional fallback; runtime repositories persist to Document DB, sessions use the Twigga CMS bridge, and media uses Twigga Object Storage unless `STORAGE_PROVIDER=local`.
3. **Tenancy on Twigga:** nested paths `churches/{churchId}/…` plus CMS session docs for `activeChurchId`; every repo filters `Ctx.churchId`. Postgres RLS is replaced, not dropped as a requirement.
4. **Auth bridge:** Twigga user roster + CMS credential/session/MFA docs preserve PIN/phone/MFA until Twigga natively covers them.
5. **All modules migrate** to Document DB (finance last with ledger redesign). No Neon sidecar at end state.
6. **UI** may use Twigga Hosting; **API** stays a Node process calling Twigga backends (Functions when available).

## Live resources (`ekklessia-cms`)

- appId `3N9nR9KZ6Xb0oGt5CFWVCKwYVqy`
- authId `3N9nR6antVTWDtfWrC2oWftqXtO`
- databaseId `3N9nRCcx9tpSJhpTIjEUXVwbebw`
- bucketId `3N9nREvgbNZnFKS3VNjZHUpNt9d`
- siteId `3n9nrekx8dfleq6at6dffurojk3`
- Endpoints: `account|database|storage.bongocloud.co.tz`

## Consequences

- Wave 1 ships `MediaStorage` + Twigga Object Storage behind `STORAGE_PROVIDER=twigga`.
- Wave 2 ships `SessionBackend` + Twigga CMS login/MFA/active-church behind `AUTH_PROVIDER=twigga`.
- Wave 3: social Document stranglers (`media_upload_sessions`, `member_posts`, `pastoral_contents`) + member-home feed repo helpers.
- Wave 4: ops Document stranglers — audit/outbox, participations, households, announcements, organisational_units (+ Twigga code sequences), import_jobs, member_service_requests, events + event_types (registrations embedded), message templates/jobs/preferences, programmes/positions/appointments, governance minutes/saved reports/delegations/appointment requests/approvals.
- Wave 5: people (church-scoped, contacts embedded), memberships (history embedded), membership applications (decisions embedded), organisation_users lookup docs, attendance sessions/records/summaries (records embedded), attendance day aggregates. People and attendance CSV exports run on Document DB. Message blast audiences resolve from people + memberships. Finance exports stay fail-closed. Governance dashboards that join finance stay on later waves.
- Wave 6: remaining attendance paths — QR tokens (global hash index), absence notices, correction requests, household attendance calendars, leadership stats. Finance collections remain later.
- Wave 7: media assets, church profile + settings (slug index), access-control roles/assignments/permission catalogue, and effective grants lookup. Platform-ops, partnerships, giving, and finance remain later.
- Wave 8: platform-ops (audit, findings, operators, support, registration, provisioning, config, integrations, monitoring, analytics), church_index for cross-tenant listing, partnerships (church-scoped CMS finance), and runtime auth identity lookups (session account, platform operator, admin dashboard access, platform audit writes). Giving and finance ledger collections remain later.
- Wave 9: remaining auth credentials (PIN hashes, PIN change/reset/recovery, session list/revoke), OTP contact/branding lookups, member invites, join requests, onboarding, leadership invites, platform search/labels, church template apply, and operator PIN reauth. Giving and finance ledger collections remain later.
- Wave 10: leftover non-finance paths — pastoral venues, templates, series/programmes, preview tokens, publication notices, member spiritual library, pastoral reactions/comments/reports, member-post reactions/comments/reports, governance workflow notification persistence and identity lookups, and giving notify preference/phone lookups. Offering and expense workflow counts stay deferred with finance. Giving repositories and finance ledger collections remain later.
- Wave 11: giving private offering notes (person + church scoped), member financial queries, giving statements, and giving-query CSV export/preview on Document DB. Private notes stay visible only to the member. Giving stays church-scoped CMS finance and never enters social DTOs.
- Wave 12: finance ledger Document DB persistence — chart of accounts, funds, financial accounts, categories, years, journals with embedded lines, offerings, pledges, expenses, budgets with embedded lines, projects and child rows, transfers, reconciliations, suppliers, bank-statement imports, posted reports, finance exports, workflow offering/expense counts, and remaining governance dashboard reads. Amounts stay integer minor units. Email and SMS provider integrations stay deferred.
- Wave 13: member feed enrichment (church branding, units, events, venues, member-post author names) and reaction/comment/bookmark totals from Document DB; pastoral analytics aggregates; public pastoral share OG branding plus share-event and rate-limit persistence; member-service SMS preference and phone lookups. Analytics stays aggregate-only. Email and SMS provider integrations stay deferred.
- Wave 14: remaining runtime Document DB reads — pastoral media metadata, member-post eligibility date of birth, member-post reports and notices, bookable pastors, person-to-user lookups, appointment-end organisation-user lookup, and pastoral studio event/unit/leadership/reach/preview/preflight checks. When `DB_PROVIDER=twigga` and `DATABASE_URL` is unset, `getDb()` returns a stub and `withTenantTx` skips the Postgres transaction. Provider defaults stay legacy until verification. Email and SMS provider integrations stay deferred. Giving, pledges, attendance, pastoral care, discipline, household children, and unconsented contacts stay out of social DTOs.
- Wave 15: Twigga PIN hashes use scrypt on credential documents; `/api/auth/*` stays closed while `AUTH_PROVIDER=twigga`; support tenant entry pins the Twigga CMS session; resumable upload chunks use object storage when `STORAGE_PROVIDER=twigga`. Provider defaults stay legacy until verification.
- Wave 16: default `DB_PROVIDER`, `AUTH_PROVIDER`, and `STORAGE_PROVIDER` to Twigga. Legacy providers remain available by setting the flags explicitly.
- Current runtime: module repositories persist to Twigga Document DB, PIN hashes use scrypt, `/api/auth/*` returns 404 while Twigga auth is active, and Sendly plus Resend cover SMS, MFA Verify, and transactional email. Setup uses `pnpm twigga:bootstrap`, `pnpm twigga:seed`, and `pnpm twigga:verify`.
- Operators must set `TWIGGA_APP_SECRET` and a service token/user; never ship secrets to the browser.
- Set Twigga auth `allowSignups: false` so only CMS-provisioned users enroll (console/MCP).

## Alternatives considered

- Big-bang SPA calling Twigga Document APIs from the browser — rejected (breaks modular API and tenancy).
- Keep Neon for finance forever — rejected (product requires full Twigga).
