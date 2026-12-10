# ADR-0005 — Twigga as platform infrastructure

**Status:** Accepted (migration in progress)  
**Date:** 2026-04-10  
**Supersedes direction in:** ADR-0001 (Neon/Vercel hosting assumptions), ADR-0002 (Better Auth as final IdP) — product contracts remain; adapters change.

## Context

Ekklesia runs as a modular Next.js monolith on Neon Postgres + Better Auth + local `.data/media`. The product goal is full deployment onto BongoCloud Twigga (Auth, Document DB, Object Storage, Hosting) for project `ekklessia-cms`, **without** abandoning:

- thin `/api/v1` + `Ctx`-first services + repositories
- multi-tenant `churchId` isolation (404 cross-tenant)
- phone/PIN login, admin OTP MFA, `activeChurchId`
- all domain modules (including finance)

Twigga Document DB is NoSQL; Better Auth’s Drizzle adapter and Neon RLS do not map 1:1.

## Decision

1. **Swap only platform seams:** `platform/db`, `platform/auth`, media blob I/O. Modules keep service APIs and OpenAPI contracts.
2. **Strangler flags:** `STORAGE_PROVIDER`, `AUTH_PROVIDER`, `DB_PROVIDER` (default legacy until each wave gates green).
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
- Wave 4 (in progress): ops Document stranglers — `audit_events` write/list, `domain_event_outbox`, `participations` / requests, `households` (children stay CMS-only; never social DTOs); feed/audience callers use `listActiveUnitIdsForPerson`.
- Later: finish messaging/events/org/governance/imports/exports/member-services, then identity and finance waves.
- Operators must set `TWIGGA_APP_SECRET` and a service token/user; never ship secrets to the browser.
- Set Twigga auth `allowSignups: false` so only CMS-provisioned users enroll (console/MCP).

## Alternatives considered

- Big-bang SPA calling Twigga Document APIs from the browser — rejected (breaks modular API and tenancy).
- Keep Neon for finance forever — rejected (product requires full Twigga).
