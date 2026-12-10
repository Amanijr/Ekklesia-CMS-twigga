# 13 — Ecosystem Vision, Core Implementation Philosophies & Two-Stage Social Architecture

**Status:** Accepted (binding across all Ekklesia engineering and AI coding agents).  
**Audience:** Every AI coding agent and human contributor.  
**Read with:** `AGENTS.md`, `docs/AGENTS.md`, `docs/01-system-architecture.md`, `docs/04-security.md`, `docs/07-backend-extraction.md`, `church-cms/docs/MEMBER_FEED_POST_MODEL.md`, `church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`, `DEC-035`.

---

## 1. Strategic North Star

**Ekklesia** is two things by design, in deliberate sequence:

1. **Today — A production-grade, phone-first Church Management System (`church-cms`):** The operational home for local parish life (people, households, membership, governance, ministries, events, Sunday attendance, double-entry finance and stewardship, pastoral care, bilingual communications, and congregation feed), piloted first with **CrossLife Mission Network** in Tanzania and built for multi-church tenancy (`church_id` on Twigga Document DB paths `churches/{churchId}/…`).
2. **Core long-term vision — The baseline ecosystem for Christian digital platforms:** Ekklesia is engineered to serve as the **verified identity, church-affiliation graph, moderation trust layer, and reusable modular engine** for companion Christian platforms — **foremost a standalone Christian social media platform**, alongside future mobile, devotional/media, Christian events, and stewardship products.

### Why a Church CMS comes first

Generic social platforms treat identity as an unanchored handle and optimize for outrage or screen time. Ekklesia starts inside real local congregations so that:

- **Identity and accountability have roots:** Accounts, church memberships, ministry participations, and pastoral/leadership roles are real, audited domain relationships — never self-declared vanity badges.
- **Social mechanics are proven in high-trust community first:** Feed contracts, composers, media pipelines, moderation queues, safety reporting, and calm engagement are built and battle-tested inside congregations before scaling across churches.
- **Parish privacy remains sacred:** Sensitive church records stay behind strict `church_id` isolation and never leak into cross-church social spaces.

---

## 2. The Six Core Implementation Philosophies (Mandatory for Every Agent)

Whenever you design a table, write a service, add an API route, or build a UI component in this repository, enforce all six philosophies:

### Philosophy 1 — Parish Operations First, Ecosystem Backbone Always
Every change must solve a real church or member need cleanly today **and** preserve clean, versioned `/api/v1` + `domain_event_outbox` seams so companion Ekklesia platforms (starting with the Christian Social Media Platform) can integrate via APIs, tokens, and events — **never** by sharing or querying CMS tables directly.

### Philosophy 2 — Two-Stage Social Boundary & Strict Privacy Firewall
- **Stage 1 (in-CMS Congregation Social Layer)** lives inside `church-cms`, strictly scoped by `church_id` from the server session.
- **Stage 2 (Cross-Church Christian Social Media Platform)** is a **separate application and data store** with its own cross-church social graph (`CommunityProfile`, handles, follow/friend edges, DMs/group chat, cross-church discovery, stories/live).
- Do **not** bolt cross-church follow graphs, public handles, or DMs onto `church-cms` tenant tables.
- Do **not** expose restricted parish data across ecosystem scopes (see Section 6 firewall).

### Philosophy 3 — Portable, Framework-Free Modules & Shared Contracts
Business modules in `church-cms/src/modules/**` must have **zero** imports from `next/*`, `react`, or `src/app/**`, expose **only** their `index.ts` surface, and define wire DTOs with Zod (`UnifiedPost` / `MemberFeedItem`, `MediaAsset` variants, engagement payloads). Shared UI primitives in `src/app/_ekklesia/**` (`compose`, `member-surfaces`, `ui`, `brand`) must stay decoupled from admin-only or route-only assumptions so both domain modules and UI surfaces can be extracted into workspace `packages/*` (`docs/07-backend-extraction.md`) and reused by the Christian Social Media Platform without rewrites.

### Philosophy 4 — Calm, Reverent, Craft-Led Social Mechanics
Borrow the **interaction craft** of modern social platforms (responsive multi-media carousels, viewport WebP variants with blur placeholders, resumable uploads on unstable links, Instagram-style fullscreen post scroll and side-by-side/bottom-sheet comment windows, preflight checks, live-edit versioning). Reject **extractive engagement incentives**: no outrage/ML engagement ranking, restrained or hidden reaction counts (`showCounts = false` on member posts), no unsolicited cross-church amplification, and pastoral/ministry moderation + safety reporting built in from day one.

### Philosophy 5 — Sharp Domain Seams
Never collapse distinct concepts onto one table or DTO:
- `UserAccount != Person != Membership != MinistryParticipation != CommunityProfile`
- `Position != Appointment != RoleAssignment`
- `ChurchTitle != SystemPermission`
- `FinancialEvent != SettledJournalPost`
- `ParishPost (church_id) != CrossChurchSocialPost`

### Philosophy 6 — Africa-First, Low-Bandwidth & Bilingual by Default
Design for phones in bright light over constrained, intermittent mobile networks: cursor pagination, bounded payloads, resumable uploads, graceful fallbacks when media variants are absent, UTC storage with `Africa/Dar_es_Salaam` display, integer minor-unit money + currency code, E.164 phone numbers, and 100% localized UI copy (`en` + `sw` via `next-intl`).

---

## 3. Inventory of Stage-1 Social Media Building Blocks Already in `church-cms`

Early discovery notes (`DEC-005`) deferred social tables until core CMS workflows existed. Core CMS Stages 1–4 shipped, and **`church-cms` now intentionally implements Stage-1 social media modules** (Phases A–E of `POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`) to introduce and validate the social experience inside local churches:

| Layer | Location in `church-cms` | Shipped social capability | How it carries into the Ecosystem / Stage-2 Social Platform |
| --- | --- | --- | --- |
| **Unified Feed & Post DTO** | `src/modules/member-home/` (`feed.ts`, `post-mappers.ts`, `feed-types.ts`) | Cursor-paginated feed (`GET /api/v1/member/feed`) unifying `pastoral`, `announcement`, and `member_post` into `MemberFeedItem` / `UnifiedPost` (`author`, `media[]`, `engagementPolicy`, `engagement`, event/venue/ministry links). | `UnifiedPost` is the canonical post card contract; `community_post` is already reserved on the union for cross-platform parity. |
| **Member UGC & Moderation** | `src/modules/member-posts/` (`member_posts`, `member_post_media`, `member_post_reactions`, `member_post_comments`, `member_post_reports`, `member_post_notices`) | Member-authored posts, eligibility & link-hold detection (`eligibility.ts`), church/ministry audience targeting, pre-publish moderation (`approve` / `decline` / `hold`), member reporting & moderator resolution. | Proves Christian community trust & safety workflows, hold heuristics, and moderation state machines before opening cross-church UGC. |
| **Publisher Studio & Share Surface** | `src/modules/pastoral/` (`post-as.ts`, `preflight.ts`, `live-edit.ts`, `templates.ts`, `verse-card.ts`, `text-post-backgrounds.ts`, `engagement.ts`, `sharing.ts`, `analytics.ts`) | Multi-identity publishing (church / ministry / leader), short coloured text-post cards, reactions, threaded comments/replies, member saved library, 24h phone preview links, and `/p/{id}` shareable permalinks with OpenGraph metadata. | Establishes creator/ministry studio patterns, institutional "post-as" delegation, and public/gated permalink previews. |
| **Social Media Pipeline** | `src/modules/media/` + `pastoral/upload-sessions.ts` + `_ekklesia/compose/media-editor.tsx` | Chunked/resumable upload sessions, client crop/aspect/filter preparation (`apply-image-edits.ts`), WebP viewport variants (`thumb`, `card`, `full`), `blurDataUrl`, focal points, video poster/duration, `youtube-lite`. | Portable low-bandwidth media pipeline ready for workspace package extraction and object-storage CDN backing. |
| **Shared Composer & Feed Viewers** | `src/app/_ekklesia/compose/`, `src/app/_ekklesia/member-surfaces/`, `src/app/(member)/_shared/post-card/` | `QuickPostShell` (`MemberQuickPost` + `PastoralQuickPost`), `PostCardView` (carousels, aspects, text backgrounds), `ReactionButton`, `FeedPostViewer` (Instagram-style fullscreen vertical snap viewer), `PostDetailModal` (wide side-by-side dialog / phone bottom sheet). | Reusable UI kit for composing, browsing, reacting, and discussing posts across parish and future social surfaces. |

---

## 4. Two-Stage Social Architecture

```mermaid
flowchart TB
  subgraph stage1 [Stage_1_Congregation_Social_In_CMS]
    ParishComposer["QuickPostShell (Pastoral + Member)"]
    ParishModules["member-home + member-posts + pastoral + media"]
    ParishUI["PostCardView + FeedPostViewer + PostDetailModal"]
    CmsDb["CMS Twigga Document DB (churches/{churchId})"]
  end

  subgraph backbone [Ekklesia_Ecosystem_Backbone]
    Auth["Twigga CMS Identity (users + MFA/PIN)"]
    Claims["Consent-Gated Church & Ministry Verification Claims"]
    Api["Versioned /api/v1 + OpenAPI + Future OIDC Scopes"]
    Outbox["domain_event_outbox"]
  end

  subgraph stage2 [Stage_2_Separate_Christian_Social_Platform]
    SocialProfile["CommunityProfile (Handles, Bio, Public Visibility)"]
    SocialGraph["Cross-Church Follow, Ministry Channels & Discovery"]
    SocialComms["Cross-Church Feed, Testimonies, Stories, DMs & Groups"]
    SocialDb["Dedicated Social Data Store"]
  end

  ParishComposer --> ParishModules
  ParishModules --> CmsDb
  ParishModules --> ParishUI
  ParishModules --> Outbox

  Auth --> Api
  Claims --> Api
  Outbox -->|"Opted-in syndication & verification events"| stage2
  Api -->|"Sign in with Ekklesia + scoped DTOs"| stage2

  SocialProfile --> SocialDb
  SocialGraph --> SocialDb
  SocialComms --> SocialDb
  stage1 -.->|"Shared packages/* contracts & UI primitives"| stage2
```

### What stays in Stage 1 (`church-cms`) vs. what belongs in Stage 2 (Christian Social Platform)

| Capability | Stage 1: `church-cms` (Parish-Scoped) | Stage 2: Christian Social Platform (Cross-Church) |
| --- | --- | --- |
| Tenancy & visibility | Single `church_id` (`all_members` or `organisational_unit`), plus explicit `/p/{id}` share policy | Public, followers, cross-church Christian communities, or verified-church circles |
| Identity & profile | Operational `Person` + consent-gated parish directory (`DEC-014`) | `CommunityProfile` (handle, bio, avatar, optional verified church/ministry badge) |
| Content & feed | Sermons, devotionals, announcements, event cards, moderated `member_post` items (chronological, calm) | Testimonies, Christian creators, churches & ministries, cross-church topics, opted-in syndicated church posts |
| Social graph | Household links + church membership + ministry/life-group participation | Follow/connection graph, ministry page followers, cross-church groups |
| Messaging | Operational SMS/WhatsApp blasts, reminders, in-app notifications | Direct messages, prayer/fellowship group chats |
| Moderation | Church pastors, ministry leaders, and church admins (`member_post_reports`) | Platform-wide trust & safety + verified church/ministry community moderators |

---

## 5. Ecosystem Seams: Shipped Today vs. Next Horizon

### Already in place (preserve stability)
- **Global account vs. tenant person split:** `user accounts` (Twigga CMS identity) are distinct from church-scoped `people` and `memberships`, enabling one believer or pastor to hold a single Ekklesia login across church life and ecosystem apps.
- **Consent & communication preferences:** `directory_opt_in` and channel preferences establish deny-by-default visibility.
- **Stable UUIDs & `/api/v1` contracts:** Churches, units/ministries, events, projects, pastoral contents, and media assets have stable UUIDs and OpenAPI-documented endpoints (`pnpm openapi:generate`).
- **Transactional outbox (`domain_event_outbox`):** Ready to publish verified lifecycle events (e.g. church verified, post marked ecosystem-shareable, membership/leadership claim revoked) without coupling databases.
- **Platform operator governance (`/platform`):** Tenant onboarding review (`/register-church`), church status, security findings, and audit already exist to anchor institutional trust (e.g. verifying real churches before granting verified church badges on the social platform).

### Next ecosystem seams (design for, build when scheduled via ADR)
1. **OAuth2 / OIDC provider ("Sign in with Ekklesia"):** Scoped first-party and partner client tokens (`openid`, `profile:basic`, `church:verified_badge`, `posts:syndicate`) without sharing session cookies across unrelated domains.
2. **Consent-gated verification claims API:** Allows a user on the Christian Social Platform to opt into displaying a cryptographically/API-verified affiliation (e.g. *Active Member* or *Ordained Pastor at CrossLife*) that automatically revokes via outbox event if membership or appointment ends.
3. **Explicit church-to-ecosystem syndication flag:** A publisher-controlled opt-in (never default) allowing a church's public sermon, event, or devotional to syndicate to its official page on the Christian Social Platform.
4. **Workspace package extraction (`docs/07-backend-extraction.md`):** Lifting `UnifiedPost` schemas, media variant helpers, and `_ekklesia` compose/post-viewer components into `packages/*` when the Stage-2 repository/app is scaffolded.

---

## 6. Non-Negotiable Privacy Firewall

No API endpoint, token scope, webhook, or outbox payload consumed by the Christian Social Media Platform (or any companion ecosystem app) may **ever** expose:

- Tithes, offerings, pledges, project commitments, partnerships, statements, or any finance/giving record.
- Individual attendance records, streaks, absence notices, or pastoral follow-up nudges.
- Pastoral care notes, counselling/visitation records, governance minutes, or church discipline records.
- Household structure, `HouseholdChild` records (minors), emergency contacts, or residential addresses.
- Phone numbers, email addresses, or parish directory membership without explicit user consent for that specific external scope.

**Agent hard stop:** If a prompt or feature asks to join CMS tables directly from an external app, add cross-church social graph tables inside `church-cms` tenant schema without an approved ADR, or include any item from the list above in a social/public DTO, **stop and ask the human**.
