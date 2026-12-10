# 01 — System Architecture

**Status:** Accepted (pilot + ecosystem backbone). **Audience:** coding agents and developers. **Read with:** `AGENTS.md`, `07-backend-extraction.md`, `13-ecosystem-and-social-platform-vision.md`.

## 1. Purpose

Describe how Ekklesia (`church-cms`) is put together so every change fits the same shape. The shape has three goals:

1. **Pilot fast and cheap:** one deployable modular monolith on a Node process, with Twigga Auth, Document DB, and Object Storage.
2. **Grow without a rewrite:** framework-free modules and `/api/v1` contracts so workspace `packages/*` and a dedicated backend can be extracted cleanly (`07-backend-extraction.md`).
3. **Anchor the Ekklesia Christian platform ecosystem:** prove calm Stage-1 social primitives inside local congregations today and expose clean identity, verified church/ministry claims, and outbox events for companion platforms — foremost the **standalone Christian Social Media Platform** (`13-ecosystem-and-social-platform-vision.md`).

## 2. Context

```
 Church admins      Members          Platform ops     (Stage 2) Christian Social Platform,
 (phone / laptop)   (mostly phone)   (/platform)       mobile apps & companion platforms
        │                 │               │                         │
        └─────────┬───────┴───────────────┘                         │
                  ▼                                                 │
        ┌─────────────────────────────────┐                         │
        │  Next.js Modular Monolith       │                         │
        │  • (admin), (member), (auth) UI │                         │
        │  • /platform operator console   │                         │
        │  • _ekklesia shared UI & compose│                         │
        │  • REST API /api/v1 ◄───────────┼─────────────────────────┘
        │  • Modules (framework-free)     │   (scoped API + OIDC + outbox events;
        └─────────────────┬───────────────┘    strict parish privacy firewall)
                          ▼
        ┌─────────────────────────────────┐
        │  Twigga Document DB             │   Also: Twigga Object Storage,
        │  churches/{churchId}/…          │   Twigga Auth, email / SMS / WhatsApp
        └─────────────────────────────────┘
```

Rule: **nothing but `church-cms`'s backend layer talks to the CMS Document DB.** The Stage-2 Christian Social Platform, mobile apps, and external integrations use `/api/v1` and `domain_event_outbox` — never the CMS database directly.

## 3. Architectural style

- **Modular monolith.** One deployable, many strictly separated modules. Not microservices.
- **API-first.** The REST API is a first-class product. The web UI is simply the first client of it.
- **Layered, one-way dependencies.** Upper layers call lower layers; never the reverse.
- **Framework-free business code.** Rules live in plain TypeScript modules that know nothing about Next.js.

## 4. Layers and the dependency rule

| Layer | Location | Responsibility | May call |
| --- | --- | --- | --- |
| Proxy (ex-middleware) | `src/proxy.ts` | Cheap early checks: redirect if no session cookie, legacy `platform.*` subdomain redirect to `/platform`, locale routing, basic headers. **Not security.** | nothing in modules |
| UI | `src/app/(admin)/**`, `src/app/(member)/**`, `src/app/(auth)/**`, `src/app/platform/**`, `src/app/_ekklesia/**` | Screens, shells, and portable design/compose/post-viewer primitives (`_ekklesia/*`). Reads/mutates data via `/api/v1`. | API layer |
| API layer | `src/app/api/v1/**/route.ts` | HTTP concerns only: parse, build `Ctx`, validate (Zod), call a service, map to response, map errors. | services |
| Services | `src/modules/<name>/service.ts` | Business rules, workflows, authorisation via policies, transactions, domain events. | repositories, other modules' public services |
| Repositories | `src/modules/<name>/repository.ts` | Twigga document reads and writes. Always tenant-scoped. | `platform/db`, `platform/twigga` |
| Platform | `src/platform/**` | Twigga clients, tenant document helpers, config, logging, errors, audit, HTTP helpers. | external libraries |

**Dependency rule (enforced by lint):** an import may only go *down* this table. `src/modules/**` may never import `next/*`, `react`, or anything in `src/app/**`.

## 5. Directory layout

```
church-cms/
├── AGENTS.md                     # Next.js agent block + pointer to root /AGENTS.md
├── docs/                         # OpenAPI spec, endpoint map, posting/feed plan, finance, pilot gates
├── messages/                     # en.json + sw.json (next-intl)
├── src/
│   ├── app/
│   │   ├── (admin)/              # church admin screens
│   │   ├── (member)/             # member parish portal + fullscreen feed/comment viewers
│   │   ├── (auth)/               # sign-in, MFA verify, PIN reset, /register, /register-church, /activate*
│   │   ├── platform/             # path-based platform operator console (/platform/*)
│   │   ├── p/[id]/               # audience/share-policy gated post permalink
│   │   ├── preview/[token]/      # 24h staff phone preview
│   │   ├── _ekklesia/            # shared tokens, shells, UI kit, QuickPostShell, PostCardView
│   │   └── api/v1/               # thin REST route handlers
│   ├── modules/                  # framework-free business & Stage-1 social modules
│   │   └── <module>/
│   │       ├── index.ts          # the ONLY public surface of the module
│   │       ├── service.ts
│   │       ├── repository.ts
│   │       ├── policies.ts       # who may do what
│   │       ├── schemas.ts        # Zod request/response schemas (= portable DTOs)
│   │       ├── mappers.ts        # document → response DTO
│   │       └── __tests__/
│   ├── platform/                 # db helpers, auth (Twigga CMS session + Ctx), twigga clients, config, errors, audit, http
│   └── proxy.ts
└── scripts/                      # Twigga bootstrap, seed, verify, OpenAPI generator
```

## 6. Module catalogue (`church-cms/src/modules/*`)

| Module | Owns | Role in CMS & Ecosystem |
| --- | --- | --- |
| `churches` | churches (tenants), settings, venues, configuration (`DEC-033`) | Tenant root & institutional church identity |
| `access-control` | roles, permissions, scoped role assignments, leadership invites, policies | RBAC & scoped parish authority |
| `people` | adult person records, contacts, consents, directory opt-in | Operational parish identity |
| `households` | households, adult relationships, `HouseholdChild` records | Family & guardian structure |
| `membership` | membership lifecycle, applications, member join requests (`/register`) | Verified church membership seam |
| `organisation` | offices/departments, ministries, life groups, programmes, positions, appointments | Organisational & leadership structure |
| `ministries` | ministry rosters, leaders, participation & join-request queues | Ministry group seam |
| `governance` | dual-control approvals, temporary SP delegations, minutes, leadership reports | Parish governance & oversight |
| `events` | events, posters, registrations, Sunday attendance sessions, QR check-in, absence notices, corrections | Gatherings & attendance |
| `pastoral` | sermons/devotionals/studies, studio composer, `post-as`, templates, live-edit, reactions/comments/library, `/p/{id}` sharing | Official church publishing & Stage-1 social engagement |
| `member-home` | `UnifiedPost` / `MemberFeedItem` mappers, cursor feed, Spiritual Growth & My Church readers | Unified post contract (`community_post` reserved) |
| `member-posts` | moderated member UGC, eligibility/hold checks, reactions, comments, safety reports | Stage-1 community UGC & trust/safety seed |
| `media` | `media_assets`, resumable upload sessions, WebP variants (`thumb`, `card`, `full`), `blurDataUrl` | Bandwidth-aware social & document media pipeline |
| `member-services` | member onboarding, self-service profile & care/request helpers | Member self-service |
| `messaging` | church/unit announcements, SMS & WhatsApp templates, blasts, notification delivery | Operational parish messaging |
| `finance` | CoA, funds, fiscal years, double-entry journals, budgets, offerings, expenses, cashbook/reconcile, pledges, fundraising projects | Restricted church accounting (strictly CMS-private) |
| `giving` | member gift history, downloadable PDF statements, finance queries | Member stewardship view (strictly CMS-private) |
| `partnerships` | recurring/covenant partnership commitments & verification into ledger | Stewardship partnerships (strictly CMS-private) |
| `imports` / `exports` | validated Excel/CSV member imports & permission-gated CSV exports | Operational data interchange |
| `platform` / `platform-ops` | `domain_event_outbox`, idempotency, `/register-church` review & provisioning, health, security findings, cross-tenant audit & support | Ecosystem & operator control plane |

Live mobile-money wallet webhooks (M-Pesa, Tigo Pesa, Airtel Money) plug into `finance` / `giving` next via idempotent webhook handlers. Check this catalogue before creating a new module; a new module needs a `docs(arch):` commit first.

## 7. Request lifecycle

For `POST /api/v1/people`:

1. **Proxy:** does a session cookie exist? (quick redirect for browser pages only).
2. **Route handler:** read the request id; resolve the session **on the server**; build `Ctx { actor, churchId, requestId, locale }`.
3. **Validate** the body with the module's strict Zod schema. Reject unknown fields.
4. **Service:** check the policy (`can(ctx, 'people:create')`); apply business rules.
5. **Repository:** write the document under `churches/{ctx.churchId}/…` and keep `churchId` equal to the session church.
6. **Audit + events:** write an audit record and any domain event with the same change.
7. **Map** the document to a response DTO; return JSON (`201`).
8. **Errors** become a standard problem response (see `03-api-architecture.md`). Nothing leaks internals.

## 8. Tenancy model

- **Tenant = church.** Church-owned documents live under `churches/{churchId}/…` and carry `churchId`.
- A person may belong to several churches. They act in **one active church at a time**, chosen explicitly and stored in the server-side session.
- Isolation is enforced in layers (details in `04-security.md`): session → `Ctx` → tenant-scoped repository → church document path and `churchId` check → cross-tenant tests.

## 9. Module rules

1. Other code imports a module only through its `index.ts`.
2. A module reads and writes **only its own collections**. Need another module's data? Call its service or react to its events.
3. Policies live with the module that owns the data.
4. DTO schemas (`schemas.ts`) are the module's contract; the API layer and OpenAPI generation reuse them.
5. Events are named `<module>.<noun>.<past-tense-verb>`, e.g. `membership.member.joined`, `events.event.published`. Payloads carry stable IDs, not whole records.
6. A module has no hidden global state. Dependencies are passed in or imported explicitly.

## 10. Data model principles

- IDs: UUID (time-ordered, e.g. UUIDv7 generated in the app). Never expose sequential integers.
- Every document: `id`, `churchId` (if tenant-owned), `createdAt`, `updatedAt`, `createdBy`, `updatedBy`.
- Soft delete (`deletedAt`) for people and records with history; hard delete only by an explicit, audited retention process.
- Money: integer minor units + `currency` (`TZS`). Never floats.
- Time: UTC timestamps. Dates without time (birthdays, event days) stay date-only strings.
- Phone numbers in E.164. Names stored as given; do not assume "first/last" structure fits everyone (allow a display name and a full name).
- Use enums sparingly; prefer lookup documents for values churches may customise (membership statuses, ministry types).
- Query by church path first, then the filter the screen actually needs.

## 11. Cross-cutting concerns

| Concern | Rule |
| --- | --- |
| Config | Read once in `platform/config`, validated with Zod at startup. No `process.env` elsewhere. |
| Logging | Structured JSON, with `requestId` and `churchId`; **no personal data** in logs. |
| Errors | Typed domain errors (`NotFoundError`, `ForbiddenError`, `ValidationError`, `ConflictError`). Mapped once, in the API layer. |
| i18n | Swahili (`sw`) and English (`en`). API sends stable error **codes**; clients translate. |
| Time zone | Store UTC; display `Africa/Dar_es_Salaam` (UTC+3, no daylight saving). |
| Pagination | Cursor-based by default. Never return unbounded lists. |
| Audit | Every create/update/delete of sensitive data and every permission change. |

## 12. Tanzania-context constraints

- **Mobile first.** Design every screen for a small phone first. Keep pages light; avoid heavy client bundles; paginate; lazy-load.
- **Unreliable networks.** Handle failed requests gracefully; make POSTs safe to retry (idempotency keys, see `03`). Plan for a PWA later (offline-friendly reading, queued actions).
- **Notifications.** SMS and WhatsApp matter more than email for many members; the `notifications` module must be channel-agnostic.
- **Mobile money** will arrive for giving/offerings: plan for asynchronous payment confirmations, webhooks, reconciliation, and idempotency.
- **Region choice.** Keep the Node host and Twigga endpoints as close to Tanzanian users as the platform allows; measure latency before fixing a deploy target.

## 13. Explicitly not now

Microservices · Kubernetes · GraphQL · WebSockets/real-time · message brokers · Server Actions for business logic · multi-region · custom auth/crypto · running long jobs inside request handlers.
Each can be reconsidered through an ADR when real need appears.

## 14. Future shape & ecosystem extraction

When the triggers in `07-backend-extraction.md` or Stage-2 ecosystem work (`13-ecosystem-and-social-platform-vision.md`) arrive:
- `src/modules/*` and reusable `_ekklesia/*` social/UI primitives lift into workspace `packages/*`.
- A dedicated backend service can host `/api/v1` behind the exact same Zod/OpenAPI contracts.
- Companion platforms — foremost the **standalone Christian Social Media Platform** — authenticate via Ekklesia OIDC/OAuth scopes and consume consent-gated church/ministry claims and `domain_event_outbox` events without ever touching the CMS database or restricted parish records.

Nothing in a day-to-day change may make that extraction or privacy boundary harder; if a change would, stop and ask.
