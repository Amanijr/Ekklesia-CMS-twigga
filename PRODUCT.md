# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary:** Church administrators and authorised pastoral/ministry leaders — running day-to-day parish operations (people, households, membership, governance, ministries, pastoral publishing studio, events, Sunday attendance, double-entry finance & stewardship, care, SMS/WhatsApp messaging, and church configuration) for their own church.

**Also served:** Members (phone-first parish portal: unified Home feed with fullscreen post viewer and responsive comment window, Spiritual Growth, My Church, Ministries & opt-in directory, Events & QR check-in, Attendance & corrections, Giving & PDF statements, Notifications, Onboarding & Profile). Platform operators (path-based `/platform` console for church onboarding review & provisioning, cross-church health, security, audit, and support). Future ecosystem users and companion apps (foremost the standalone Christian social media platform) consuming Ekklesia identity, verified church/ministry affiliation claims, and modular social primitives over `/api/v1`.

## Product Purpose

**Ekklesia** is a church management system for real parish life — and by architectural design, the **verified identity, church-affiliation graph, trust, and modular engine** for a broader **Christian digital platform ecosystem**, foremost an upcoming **standalone Christian social media platform**.

It helps church staff run operations in one calm system, gives members a phone-first parish home, and proves high-trust social community mechanics inside local congregations first, with strict tenant isolation (`church_id` on Twigga Document DB paths `churches/{churchId}/…`) and a parish privacy firewall so sensitive church records never mix across tenants or leak into cross-church social spaces.

**First pilot:** CrossLife Mission Network (Tanzania), currently a single-church operation. Long-term direction is a multi-church operational backbone powering companion Christian platforms.

**Success:** Staff complete pastoral, governance, attendance, and financial workflows reliably; members engage calmly on phones over slow or unstable networks in English or Swahili; tenant isolation and privacy hold under real use; and framework-free domain modules + `/api/v1` contracts stay clean for ecosystem reuse. Core CMS Stages 1–4, Finance Department + Giving, Onboarding, and Stage-1 Parish Social (Posting & Feed Phases A–E) run on Twigga Document DB; Stage 5 (CrossLife pilot readiness & UAT) is the current delivery focus.

## Positioning

Built for phones first, constrained connectivity, and bilingual English + Swahili (`en` + `sw`), with live mobile-money wallet gateways (M-Pesa and similar) planned next on top of the shipped ledger — not a desktop-first Western SaaS clone and not an unanchored, outrage-ranked social feed. Architecture and product rules treat the versioned `/api/v1` API, framework-free `src/modules/*`, and per-church tenancy as hard boundaries: church operations remain strictly tenant-scoped while portable contracts (`UnifiedPost`, media variants, moderation, `domain_event_outbox`) seed the Christian ecosystem (`docs/13-ecosystem-and-social-platform-vision.md`).

## Operating Context

- **Surfaces:** Admin app (`/admin/*`), member portal (`/(member)/*`), auth & onboarding (`/(auth)/*`), public-gated post share (`/p/[id]`), and platform operator console (`/platform/*`; legacy `platform.*` subdomains redirect).
- **Pilot org baseline:** CrossLife leadership and ministry structure as published on crosslife.live (starting reference, not proof of every access right).
- **Environments:** Web on phones and desktops; `Africa/Dar_es_Salaam` display time; UTC storage; money as integer minor units + currency; phones in E.164.
- **Auth:** Twigga CMS sessions — member email/phone + PIN; admin PIN + OTP MFA.
- **Stack:** Next.js 16, React 19, Twigga Document DB, Twigga Object Storage, Sendly SMS, Resend email. See `docs/02-technology-stack.md`.
- **Two-stage social architecture (`DEC-035`):**
  - **Stage 1 (in `church-cms`, shipped):** Congregation-scoped (`church_id`) social modules (`member-home` `UnifiedPost` cursor feed, `member-posts` moderated UGC & safety reports, `pastoral` composer/engagement/`/p/{id}` share, `media` WebP variants & resumable uploads, `_ekklesia` `QuickPostShell`, `PostCardView`, `FeedPostViewer`, `PostDetailModal`) introduce calm, moderated community interaction inside local churches.
  - **Stage 2 (separate ecosystem app):** Cross-church Christian Social Media Platform (`CommunityProfile`, `@handles`, follow/connection graph, DMs/groups, cross-church discovery) built as a separate deployable and data store over `/api/v1` + OIDC + `domain_event_outbox`.

**Out of current `church-cms` scope:** Multi-campus branch workflows, native mobile wrappers, production CrossLife PII as seed, live mobile-money payment webhooks, and cross-church follower graphs/handles/DMs inside the parish CMS database (reserved for the Stage-2 Christian Social Platform).

## Capabilities and Constraints

**In product today (Twigga Document DB):** people & households; membership & join workflows (`/register` → `/activate`); reviewed church onboarding (`/register-church` → `/activate-church`); organisation, governance, delegations & approvals; ministries & join requests; pastoral studio, templates, planner & Stage-1 parish social feed/member posts/reactions/comments/shares; events, QR check-in, Sunday attendance, absence notices & corrections; full double-entry finance department (CoA, funds, journals, budgets, offerings, expenses, cashbook/reconcile, pledges, fundraising projects, partnerships) + member giving statements/queries; SMS/WhatsApp messaging & care; configurable church settings; bilingual `en`/`sw` i18n; `/platform` operator console.

**Hard constraints:** every church-owned query scoped by server-session `church_id`; no Next.js Server Actions for business operations; `src/modules/**` strictly free of `next/*`, `react`, and `src/app/**`; no real member/pastoral/financial PII in fixtures, commits, or screenshots; giving, attendance, pastoral notes, household minors, and unconsented contacts never exposed to social or ecosystem scopes.

**Next / deferred:** Posting Phase F (highlights rail); pilot ops & UAT sign-off; live mobile-money wallet webhooks; multi-campus support when needed; workspace `packages/*` + dedicated backend extraction (`docs/07-backend-extraction.md`) and Stage-2 Christian Social Platform foundations (OIDC scopes, verified church/ministry claims).

## Brand Commitments

- **Name:** Ekklesia (product & ecosystem). CrossLife Mission Network is the pilot church, not the permanent product identity.
- **Mark:** Approved fish + integrated cross; geometry must not be redesigned. Canonical assets under `/branding/` and `<BrandMark>`; do not use old geometric “E” placeholders in UI.
- **Voice / personality (binding from brand docs):** calm, warm, trustworthy, reverent but modern; ivory/white with charcoal structure; gold as a quiet accent, never a theme.
- **Typography commitments already in brand usage:** DM Sans for UI; Fraunces italic only for scripture/devotional quote class; no Inter.
- **Anti-references:** FundFlow is a structural/engineering lesson source only (not a visual identity to copy wholesale); RentFlow is banned as reference.

## Evidence on Hand

- Product, agent & ecosystem spine: `README.md`, `AGENTS.md`, `docs/AGENTS.md`, `docs/13-ecosystem-and-social-platform-vision.md`
- Brand and UI system: `docs/ekklesia/brand-usage.md`, `design-tokens.md`, `visual-direction.md`, assets under app `/branding/`
- CrossLife public org baseline: https://www.crosslife.live/, leadership and ministries pages
- Pilot/status: `church-cms/docs/PILOT_READINESS.md`, `STAGE_GATES.md`, `POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`
- **Do not fabricate:** real CrossLife member data, testimonials, pricing, licensing claims, or unverified hierarchy/approval chains beyond published website baseline

## Product Principles

1. **Tenant isolation & parish privacy firewall are non-negotiable** — one church never sees another’s data, and private parish records never cross into external social/ecosystem scopes.
2. **Parish truth first, ecosystem modularity always** — validate with real church operations while keeping modules framework-free and contracts reusable across the Ekklesia ecosystem.
3. **Phones and constrained networks first** — admin, member, and social surfaces must remain fast and resilient on small screens and slow links.
4. **Domain distinctions stay sharp** — `UserAccount != Person != Membership != MinistryParticipation != CommunityProfile`; `ChurchTitle != SystemPermission`; `FinancialEvent != SettledJournalPost`.
5. **Calm, reverent social craft** — borrow modern interaction polish; reject rage-ranking, vanity pressure, and unmoderated noise.

## Accessibility & Inclusion

- Bilingual readiness (English + Swahili): avoid truncating headings; allow wrapping; all user-facing strings through `next-intl` (`en.json` + `sw.json`).
- Contrast and focus minima from brand usage: body text >= 4.5:1; large text/UI glyphs >= 3:1; visible focus rings; touch targets >= 44px; status never by colour alone.
- Design for bright outdoor screens and low bandwidth; do not assume high-end devices.
