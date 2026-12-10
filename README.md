# Ekklesia

**Ekklesia** is a phone-first **Church Management System** built for real parish life — piloted first with **CrossLife Mission Network** in Tanzania — and engineered as the **verified identity, church-affiliation graph, trust, and modular backbone** for a broader **Christian digital platform ecosystem**, foremost an upcoming **standalone Christian social media platform**.

It gives church leaders one calm operational system to run their congregation, gives members a mobile-first parish home, and introduces modular, high-trust social building blocks inside local churches first — while ensuring one church’s private records never mix with another’s or leak into cross-church social spaces.

---

## Who it’s for

| Audience | What they get |
| --- | --- |
| **Church administrators & pastoral leaders** | People, households, membership, governance, ministries, pastoral publishing studio, events, Sunday attendance, double-entry finance & stewardship, care, SMS/WhatsApp messaging, exports, and church configuration |
| **Members** | Phone-first parish Home feed (posts, carousels, fullscreen post viewer, responsive comment window, reactions, saved library, moderated member posts), Spiritual Growth, My Church, Ministries & directory, Events & QR check-in, Attendance & corrections, Giving & PDF statements, Notifications, and Profile |
| **Platform operators** | Path-based `/platform` console for church onboarding review & provisioning, health, monitoring, integrations, access, audit, security findings, and reason-logged church support |
| **Ecosystem & future platforms** | Clean `/api/v1` contracts, global identity (`users` vs tenant `people`), `domain_event_outbox`, and portable framework-free modules (`UnifiedPost`, media variants, moderation) ready to power the standalone Christian Social Media Platform and companion apps |

Built for **phones first**, constrained or intermittent connectivity, and **English + Swahili** (`en` + `sw`). Live mobile-money wallet gateways (M-Pesa and similar) are planned next on top of the shipped ledger and giving modules.

---

## Ecosystem Vision & Two-Stage Social Architecture

Rather than launching an unanchored social network, Ekklesia builds Christian community in two connected stages (see [`docs/13-ecosystem-and-social-platform-vision.md`](docs/13-ecosystem-and-social-platform-vision.md)):

1. **Stage 1 — Congregation Social Layer (shipped inside `church-cms`):** Calm, `church_id`-isolated social modules prove publishing, viewing, discussion, and moderation inside real congregations:
   - `member-home` — unified `MemberFeedItem` / `UnifiedPost` cursor feed (`pastoral`, `announcement`, `member_post`, with `community_post` reserved).
   - `member-posts` — member-authored posts, eligibility & link-hold checks, church/ministry audience targeting, pre-publish moderation, and safety reporting.
   - `pastoral` — publisher studio (`post-as` church/ministry/leader, preflight, live-edit versioning, templates, coloured text-post cards, reactions, threaded comments, bookmarks, `/p/{id}` share permalinks).
   - `media` + `_ekklesia` UI — resumable uploads, WebP viewport variants + blur placeholders, `QuickPostShell`, `PostCardView` carousels, `ReactionButton`, fullscreen `FeedPostViewer`, and `PostDetailModal` (desktop side-by-side modal / phone bottom sheet).
2. **Stage 2 — Standalone Christian Social Media Platform (ecosystem horizon):** Separate application and data store (`CommunityProfile`, `@handles`, cross-church follow & faith graph, creator/ministry channels, DMs/groups, cross-church discovery) consuming Ekklesia identity, consent-gated verified church/ministry badges, and opted-in syndicated church posts via `/api/v1` + `domain_event_outbox` — **never** reading CMS tables directly and **never** receiving private parish data (giving, attendance, pastoral care notes, minors, or unconsented contacts).

---

## What `church-cms` covers today

### Admin app (`/admin/*`)
- **People & households** — individual adult records, contacts, consents, family/guardian households, child records, CSV/Excel imports & exports  
- **Membership** — visitor → active → inactive lifecycle, applications, member join requests (`/register` → `/activate`)  
- **Organisation & governance** — offices/departments, ministries, life groups, programmes, leadership positions/appointments, temporary delegations, dual-control approvals inbox, minutes, leadership reports, church audit log  
- **Ministries** — unit rosters, leadership, and ministry join-request approval queues  
- **Pastoral studio & feed moderation** — composer, phone preview links, planner calendar, templates, verse cards, media library, analytics, and `member-posts` moderation/reports  
- **Events & Sunday attendance** — event posters & registrations, multi-service sessions, QR check-in, roll call & headcounts, absence notices, attendance corrections queue, gentle follow-up indicators  
- **Finance department & stewardship** — chart of accounts, funds, fiscal years, double-entry journals & reversals, M/Q/Y budgets, offerings verify, expenses & disbursements, cashbook & bank reconciliation, pledges, fundraising projects, partnerships, and member giving query/statement workflows  
- **Messaging & care** — church/unit announcements, SMS & WhatsApp templates/blasts, pastoral care tracking  
- **Church configuration** — configurable church profile, venues, terminology, and module policies  

### Member portal (`/(member)/*`)
- **Home & social feed** — next-service hero, urgent notices, unified chronological feed, fullscreen post scroll viewer, responsive comment window, reactions, bookmarks, and gated member post composer  
- **Spiritual Growth** — sermons, devotionals, studies, series, and programmes reader  
- **My Church & Community** — church profile, service times/venues, ministries & life-group discovery/requests, consent-gated member directory  
- **Events & Attendance** — event registration, QR check-in, personal/household attendance calendar, absence notices, and “I was there” correction requests  
- **Giving** — personal gift history, pledges, fundraising project commitments, partnerships, downloadable PDF statements, and finance queries  
- **Onboarding & Profile** — guided member onboarding, bilingual locale (`en`/`sw`), notification preferences, and avatar crop/upload  

### Platform operator console (`/platform/*`) & church onboarding
- Path-based operator console on `/platform` (legacy `platform.*` subdomains redirect) covering overview, `/register-church` applications → verification → async tenant provisioning → `/activate-church`, churches (reason-logged support entry), access, growth, monitoring, integrations, audit explorer, security findings, and fault response.

---

## How it’s built

Ekklesia is a **modular monolith** designed for clean package and backend extraction (`docs/07-backend-extraction.md`). The current runtime stack is recorded in [`docs/02-technology-stack.md`](docs/02-technology-stack.md) and [ADR-0005](docs/09-adr-0005-twigga-platform.md).

- **Next.js 16.4.5 (App Router) + React 19.3 + TypeScript**
- **Node.js 22+** and **pnpm**
- **BongoCloud Twigga** for Auth, Document DB, and Object Storage (`twigga` client)
- **Twigga CMS sessions** (member email/phone + PIN; admin PIN + OTP MFA; scrypt PIN hashes)
- **Versioned REST API** under `/api/v1/...` (OpenAPI + Swagger UI at `/api/docs`)
- **Framework-free domain modules** in `church-cms/src/modules/*` (`next/*`, `react`, and `src/app/**` imports forbidden)
- **Sendly** for live SMS and MFA Verify, **Resend** for transactional email, with Briq and SMSGate still available as adapters
- **Bilingual i18n** via `next-intl` (`en` + `sw`)
- **Tailwind CSS 4**, Zod, `sharp`, `pdf-lib`, and `qrcode`

```
Browser / phone                 (Stage 2) Christian Social Platform & companion apps
      │                                           │
      ▼                                           │ (scoped /api/v1 + OIDC + outbox events)
 Next.js App Router  ── UI (admin · member · /platform)
      │                                           │
      ▼                                           ▼
 /api/v1/* handlers  ── thin: parse (Zod) → build Ctx → call service
      │
      ▼
 modules/*/service   ── framework-free rules + policies + domain_event_outbox
      │
      ▼
 Twigga Document DB  ── churches/{churchId}/… tenant isolation
 Twigga Object Storage ── media and upload blobs
```

---

## Repository layout

```
.
├── README.md                 ← product & ecosystem overview (you are here)
├── AGENTS.md                 ← universal AI agent constitution (read first; linked by CLAUDE.md, GEMINI.md, Copilot, Cursor)
├── PRODUCT.md                ← product definition & positioning
├── church-cms/               ← runnable Next.js modular monolith
│   ├── src/app/              ← (admin), (member), (auth), platform, _ekklesia UI + /api/v1 routes
│   ├── src/modules/          ← framework-free domain & Stage-1 social modules
│   ├── src/platform/twigga/  ← Twigga Auth, Document DB, and storage clients
│   └── docs/                 ← app-level API map, posting/feed plan, finance, stage gates, UAT
└── docs/                     ← engineering constitution, architecture, security, ADRs, ecosystem vision, BA pack
```

---

## Quick start

```bash
cd church-cms
pnpm install
cp .env.example .env.local
# Set TWIGGA_APP_SECRET and TWIGGA_SERVICE_EMAIL + TWIGGA_SERVICE_PASSWORD
# (or TWIGGA_ACCESS_TOKEN). Keep secrets server-only.
pnpm twigga:bootstrap   # permissions catalogue + platform operator
pnpm twigga:seed        # optional verification fixtures
pnpm dev
```

- App: [http://127.0.0.1:3000](http://127.0.0.1:3000) · Platform console: [http://127.0.0.1:3000/platform](http://127.0.0.1:3000/platform)  
- API docs (local): [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs)  

Full setup, reset commands, and smoke scripts: [`church-cms/README.md`](church-cms/README.md).

---

## Status

- **CMS & Stage-1 Parish Social:** Core Stages **1–4**, leadership governance (**4b**), full Finance Department + Member Giving, Church & Member Onboarding (`DEC-032`), Configurable Church Engine (`DEC-033`), and Posting & Feed **Phases A–E** (`UnifiedPost`, media variants, composer, previews, planner, templates, share sheet, member posts, fullscreen viewer & comment modal) run on the Twigga Document DB stack.
- **Stage 5 (CrossLife pilot readiness):** In progress — UAT sign-off, ops rehearsal alignment, and PDPA review ([`church-cms/docs/PILOT_READINESS.md`](church-cms/docs/PILOT_READINESS.md), [`church-cms/docs/STAGE_GATES.md`](church-cms/docs/STAGE_GATES.md)).
- **Deferred / separate scope:** Multi-campus branch workflows, live mobile-money gateway webhooks, native mobile wrappers, and the **Stage-2 Cross-Church Christian Social Media Platform** (separate deployable built on Ekklesia APIs).

---

## Principles that matter

1. **Tenant isolation & parish privacy firewall** — every church-owned query is scoped by server-session `church_id`; giving, attendance, pastoral notes, minors, and unconsented contacts never cross into social or ecosystem scopes.  
2. **The API & modules are the product** — business capabilities live in framework-free `src/modules/*` behind versioned `/api/v1` endpoints, ready for package and backend extraction.  
3. **Calm, reverent community craft** — modern social polish without rage-ranking or vanity metrics.  
4. **Small, reviewable history** — granular Conventional Commits (`docs/06-git-discipline.md`).

---

## Learn more

| Topic | Doc |
| --- | --- |
| Universal AI agent constitution | [`AGENTS.md`](AGENTS.md) · [`docs/AGENTS.md`](docs/AGENTS.md) |
| Ecosystem vision & social architecture | [`docs/13-ecosystem-and-social-platform-vision.md`](docs/13-ecosystem-and-social-platform-vision.md) |
| System architecture & extraction plan | [`docs/01-system-architecture.md`](docs/01-system-architecture.md) · [`docs/07-backend-extraction.md`](docs/07-backend-extraction.md) |
| Technology stack & API conventions | [`docs/02-technology-stack.md`](docs/02-technology-stack.md) · [`docs/03-api-architecture.md`](docs/03-api-architecture.md) |
| Security, tenancy & authentication | [`docs/04-security.md`](docs/04-security.md) · [`docs/09-adr-0005-twigga-platform.md`](docs/09-adr-0005-twigga-platform.md) |
| Church onboarding & configuration | [`docs/11-church-onboarding.md`](docs/11-church-onboarding.md) · [`docs/12-church-configuration.md`](docs/12-church-configuration.md) |
| Releases / SemVer / tags | [`docs/10-release-versioning.md`](docs/10-release-versioning.md) |
| Ekklesia brand & UI system | [`docs/ekklesia/`](docs/ekklesia/) |
| Business analysis & decision log | [`docs/CMS_Business_Analysis/`](docs/CMS_Business_Analysis/) |

---

## Licence & contribution

Private product repository for AMVA-TECH / Ekklesia. Contribution follows [`AGENTS.md`](AGENTS.md), [`docs/AGENTS.md`](docs/AGENTS.md), and [`docs/06-git-discipline.md`](docs/06-git-discipline.md).
