# AGENTS.md — Ekklesia Universal Agent Constitution

**Status:** MANDATORY for every AI coding agent (Cursor, Claude Code, OpenAI Codex, GitHub Copilot, Gemini, Windsurf, Cline/Roo, OpenCode, Aider, Devin) and human contributor.  
**Canonical deep references:** [`docs/AGENTS.md`](docs/AGENTS.md) (full engineering constitution) · [`docs/13-ecosystem-and-social-platform-vision.md`](docs/13-ecosystem-and-social-platform-vision.md) (ecosystem north star, social module inventory, privacy firewall) · [`docs/14-platform-read-and-media.md`](docs/14-platform-read-and-media.md) (indexes, slim read APIs, image variants, ~1s Home shell).

---

## 1. What Ekklesia Is (Grasp This First)

Ekklesia is **both** a Church Management System today **and** the foundational backbone for a broader **Christian digital platform ecosystem** — foremost an upcoming **standalone Christian social media platform**:

1. **Today (`church-cms/`):** A phone-first, multi-tenant (`church_id` + `churches/{churchId}/…` Document DB paths) modular monolith in Next.js 16 + TypeScript, using Twigga Auth, Document DB, and Object Storage, piloted with **CrossLife Mission Network** in Tanzania (English + Swahili). Covers church admin operations, full double-entry finance & stewardship, Sunday attendance, member portal, reviewed church onboarding (`/register-church`), `/platform` operator console, **and Stage-1 congregation social media modules**.
2. **Shipped Stage-1 Social Seed (in `church-cms/`):** Social media primitives are already implemented as clean modules to prove calm, high-trust community mechanics inside local congregations first:
   - `src/modules/member-home` — unified `MemberFeedItem` / `UnifiedPost` feed contract (`pastoral`, `announcement`, `member_post`, with `community_post` reserved) + cursor pagination.
   - `src/modules/member-posts` — user-generated member posts, eligibility/link-hold checks, church/ministry audience targeting, moderation queue, and safety reporting.
   - `src/modules/pastoral` — publisher studio (`post-as`, preflight, live-edit versioning, templates, coloured text-post backgrounds, reactions, threaded comments, saved library, `/p/{id}` share permalinks).
   - `src/modules/media` + `src/app/_ekklesia/compose` + `member-surfaces` + `(member)/_shared/post-card` — resumable uploads, WebP viewport variants + blur placeholders, `QuickPostShell`, `PostCardView` carousels, `ReactionButton`, fullscreen `FeedPostViewer`, and responsive `PostDetailModal` (desktop side-by-side modal / phone bottom sheet).
3. **Next Horizon (Stage-2 Ecosystem Platforms):** The standalone **Christian Social Media Platform** (and future mobile, devotional/media, and events apps) will live as **separate applications with their own cross-church data stores**, consuming Ekklesia identity, consent-gated church/ministry verification claims, opted-in church posts, and `domain_event_outbox` events over versioned `/api/v1` — while reusing extracted `packages/*` modules and UI primitives (`docs/07-backend-extraction.md`).

---

## 2. Six Core Implementation Philosophies (Enforce on Every Task)

1. **Parish Operations First, Ecosystem Backbone Always:** Solve the congregation's operational or pastoral need cleanly today while keeping `/api/v1` DTOs, identity, and `domain_event_outbox` clean for companion Ekklesia apps. External apps **never** query the CMS database directly.
2. **Two-Stage Social Boundary & Privacy Firewall:** In-CMS social features stay strictly scoped to `church_id`. Cross-church follow graphs, public handles (`CommunityProfile`), and DMs belong to the separate Stage-2 Christian Social Platform. **Giving, pledges, attendance records, pastoral care notes, discipline, household children, and unconsented contacts must NEVER enter social or ecosystem DTOs.**
3. **Portable, Framework-Free Modules & Shared Contracts:** `church-cms/src/modules/**` must never import `next/*`, `react`, or `src/app/**`, must export only via `index.ts`, and must validate contracts with Zod (`UnifiedPost`, `MediaAsset` variants) so modules and `_ekklesia/*` UI primitives can be lifted into workspace `packages/*` without rewrites.
4. **Calm, Reverent, Craft-Led Social UX:** Borrow proven social *craft* (carousels, WebP blur-up variants, resumable uploads, responsive viewer/comment modals, live-edit safety); reject extractive *incentives* (no rage/ML ranking, `showCounts` restrained or off on member posts, church/ministry moderation first).
5. **Sharp Domain Seams:** `UserAccount != Person != Membership != MinistryParticipation != CommunityProfile`; `Position != Appointment != RoleAssignment`; `ChurchTitle != SystemPermission`; `FinancialEvent != SettledJournalPost`. Never attach cross-church social bios/handles to `Person` or `Membership`.
6. **Africa-First, Low-Bandwidth & Bilingual (`en` + `sw`):** Design for phones over slow/intermittent links (cursor pagination, bounded payloads), UTC in DB / `Africa/Dar_es_Salaam` in UI, integer minor-unit money + currency, E.164 phones, and zero hard-coded UI strings (`next-intl` in `messages/en.json` + `messages/sw.json`).

---

## 3. Non-Negotiable Engineering & Security Rules

1. **Tiny, single-concern commits:** Conventional Commits (`type(scope): imperative summary`), max 72 chars, no full stop, aim under ~50 lines per commit (`docs/06-git-discipline.md`). Never leave uncommitted work; never use `--no-verify`.
2. **Branch model:** `master` = production, `staging` = pre-prod; branch `feat|fix|chore|hotfix/<kebab>` off `staging` (hotfixes off `master`); short-lived PRs (1–3 days) into `staging`; Preview URL + 1 approval + green checks; **squash and merge**; promote `staging` → `master` (`docs/06-git-discipline.md` §7, `.cursor/rules/60-git-branching-deployment.mdc`).
3. **Tenant isolation always:** Every church-owned query filters by server-session `church_id` and stays under `churches/{churchId}/…`. Never trust client-supplied `church_id`; return `404` (not `403`) across tenants.
4. **Thin `/api/v1` route handlers, no Server Actions for business ops:** Route handlers parse input, build `Ctx`, call `modules/<name>/service.ts`, and map DTOs. Every service function takes `Ctx` first.
5. **No secrets or real PII:** Never log, commit, seed, or screenshot secrets, tokens, OTPs, real phones, giving, or pastoral notes.
6. **When unsure, stop and ask** — especially on tenancy, security, destructive migrations, or cross-app data exposure.

---

## 4. Key Commands (run inside `church-cms/`)

- `pnpm check` — `typecheck` + `lint` + `test` + `build`
- `pnpm i18n:check` — verify `en.json` and `sw.json` key parity
- `pnpm twigga:bootstrap` / `pnpm twigga:seed` / `pnpm twigga:verify` — Twigga setup and live checks
- `pnpm openapi:generate` — regenerate `docs/api/openapi.json` + `ENDPOINT_MAP.md`

---

## 5. Task Routing Map (Read Before Touching That Area)

| Area | Read first |
| --- | --- |
| Full engineering rules, commit loop & trunk shipping | [`docs/AGENTS.md`](docs/AGENTS.md), [`docs/05-code-quality.md`](docs/05-code-quality.md), [`docs/06-git-discipline.md`](docs/06-git-discipline.md) §7, [`.cursor/rules/60-git-branching-deployment.mdc`](.cursor/rules/60-git-branching-deployment.mdc) |
| Ecosystem vision, social modules & privacy firewall | [`docs/13-ecosystem-and-social-platform-vision.md`](docs/13-ecosystem-and-social-platform-vision.md), [`docs/CMS_Business_Analysis/04_domain_and_data/05_SOCIAL_EXTENSION_MAP.md`](docs/CMS_Business_Analysis/04_domain_and_data/05_SOCIAL_EXTENSION_MAP.md) |
| Layers, modules & future package/backend extraction | [`docs/01-system-architecture.md`](docs/01-system-architecture.md), [`docs/07-backend-extraction.md`](docs/07-backend-extraction.md) |
| REST API conventions & auth/RBAC/tenancy security | [`docs/03-api-architecture.md`](docs/03-api-architecture.md), [`docs/04-security.md`](docs/04-security.md), [`docs/09-adr-0005-twigga-platform.md`](docs/09-adr-0005-twigga-platform.md) |
| Posting, `UnifiedPost` feed & member surfaces | [`church-cms/docs/MEMBER_FEED_POST_MODEL.md`](church-cms/docs/MEMBER_FEED_POST_MODEL.md), [`church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`](church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md), [`docs/ekklesia/visual-direction.md`](docs/ekklesia/visual-direction.md) |
| Read performance, Twigga indexes, list/media payloads | [`docs/14-platform-read-and-media.md`](docs/14-platform-read-and-media.md), [`church-cms/src/platform/twigga/indexes.ts`](church-cms/src/platform/twigga/indexes.ts) |
| Church onboarding, configuration & releases | [`docs/11-church-onboarding.md`](docs/11-church-onboarding.md), [`docs/12-church-configuration.md`](docs/12-church-configuration.md), [`docs/10-release-versioning.md`](docs/10-release-versioning.md) |
