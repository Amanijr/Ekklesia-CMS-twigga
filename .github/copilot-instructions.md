# Ekklesia — GitHub Copilot Instructions

Canonical sources (read in full when touching architecture, schemas, APIs, or social/member surfaces):
- [`AGENTS.md`](../AGENTS.md) — universal agent constitution & task routing
- [`docs/AGENTS.md`](../docs/AGENTS.md) — full engineering & commit rules
- [`docs/13-ecosystem-and-social-platform-vision.md`](../docs/13-ecosystem-and-social-platform-vision.md) — ecosystem north star, Stage-1 social module inventory, privacy firewall

## What Ekklesia Is

Ekklesia is **both** a multi-tenant, phone-first **Church Management System** (`church-cms/`, piloted with CrossLife Mission Network in Tanzania) **and** the **verified identity, church-graph, trust, and modular engine** for a broader **Christian digital platform ecosystem** — foremost an upcoming **standalone Christian social media platform**.

Stage-1 social media building blocks already live inside `church-cms/` (`src/modules/member-home`, `src/modules/member-posts`, `src/modules/pastoral`, `src/modules/media`, `src/app/_ekklesia/compose`, `src/app/_ekklesia/member-surfaces`, `src/app/(member)/_shared/post-card`) to prove calm, high-trust social mechanics inside local congregations before scaling across churches.

## Six Core Implementation Philosophies (Enforce Always)

1. **Parish Operations First, Ecosystem Backbone Always:** Solve the church's real need today while keeping `/api/v1` contracts, identity (`users` vs `people`), and `domain_event_outbox` clean for companion Ekklesia apps. External apps never read the CMS DB directly.
2. **Two-Stage Social Boundary & Strict Privacy Firewall:** In-CMS social features stay strictly scoped to server-session `church_id`. Cross-church follow graphs, public handles (`CommunityProfile`), and DMs belong to the separate Stage-2 Christian Social Platform. **Giving, pledges, attendance records, pastoral care notes, discipline, household children, and unconsented contacts must NEVER appear in social or ecosystem DTOs.**
3. **Portable, Framework-Free Modules & Shared Contracts:** `church-cms/src/modules/**` must never import `next/*`, `react`, or `src/app/**`, must export only via `index.ts`, and must validate DTOs with Zod (`UnifiedPost` / `MemberFeedItem`, `MediaAsset` variants) so modules and `_ekklesia/*` UI primitives can be extracted into workspace `packages/*` (`docs/07-backend-extraction.md`).
4. **Calm, Reverent, Craft-Led Social UX:** Borrow modern social craft (carousels, WebP blur-up variants, resumable uploads, fullscreen post viewer, desktop side-by-side / phone bottom-sheet comment window); reject rage/ML ranking (`showCounts` restrained/off on member posts; pastoral/ministry moderation first).
5. **Sharp Domain Seams:** `UserAccount != Person != Membership != MinistryParticipation != CommunityProfile`; `Position != Appointment != RoleAssignment`; `ChurchTitle != SystemPermission`; `FinancialEvent != SettledJournalPost`.
6. **Africa-First, Low-Bandwidth & Bilingual (`en` + `sw`):** Cursor pagination, bounded payloads, UTC in DB / `Africa/Dar_es_Salaam` in UI, integer minor-unit money + currency, E.164 phones, and zero hardcoded UI copy (`next-intl` in `messages/en.json` + `messages/sw.json`).

## Non-Negotiable Rules

- **Tenant isolation:** Scope every church-owned query by server-session `church_id` (+ RLS); return `404` across tenants.
- **API-first:** Thin `/api/v1/**/route.ts` handlers calling `modules/*/service.ts` with `Ctx`; never use Next.js Server Actions for business operations.
- **Privacy & commits:** No secrets or real PII anywhere; small single-concern Conventional Commits (`docs/06-git-discipline.md`).
