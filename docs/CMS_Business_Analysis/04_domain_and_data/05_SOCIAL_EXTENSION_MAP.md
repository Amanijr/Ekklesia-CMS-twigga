# 05 — Social Extension Map (Two-Stage Architecture)

**Status:** Active boundary — Stage-1 Congregation Social shipped in `church-cms`; Stage-2 Cross-Church Christian Social Media Platform reserved as a separate ecosystem app.  
**Decision:** `DEC-035` (refining `DEC-005`).  
**Canonical reference:** [`docs/13-ecosystem-and-social-platform-vision.md`](../../13-ecosystem-and-social-platform-vision.md).

## 1. Two-Stage Rule

1. **Stage 1 — Congregation Social Layer (inside `church-cms`, shipped):** Parish-scoped (`church_id` on `churches/{churchId}/…`) social media modules (`member-home`, `member-posts`, `pastoral` engagement & `/p/{id}` sharing, `media` WebP variants & upload sessions, `_ekklesia/compose`, `_ekklesia/member-surfaces`, `FeedPostViewer`, `PostDetailModal`) deliberately seed and prove calm social mechanics inside local churches.
2. **Stage 2 — Cross-Church Christian Social Media Platform (separate app & data store):** Cross-church social graphs (`CommunityProfile`, handles, follow/connection edges, DMs/group chats, stories/live, cross-church discovery) **must not** be added as tenant tables inside `church-cms`. They live in a separate application that integrates with Ekklesia by **stable UUIDs, scoped `/api/v1` DTOs, OAuth/OIDC claims, and `domain_event_outbox`** — never by sharing the CMS database.

```mermaid
flowchart LR
  subgraph cms [Ekklesia_CMS_Stage_1]
    UserAcc[UserAccount]
    Person
    Membership
    OrgUnit
    EventAndProject["Event / Project"]
    Consent
    ParishSocial["Stage-1 Social Modules (UnifiedPost, member_posts, pastoral, media_assets)"]
    Outbox[DomainEventOutbox]
  end
  subgraph stage2Social [Christian_Social_Platform_Stage_2]
    CommunityProfile
    CrossChurchGraph["Follow / Faith Graph"]
    SocialFeed["Cross-Church Feed & Syndicated Church Posts"]
    Chat["DMs & Fellowship Groups"]
  end
  UserAcc -->|"SSO / OIDC scopes"| CommunityProfile
  Membership -->|"consent-gated verified badge"| CommunityProfile
  OrgUnit -->|"ministry/page identity via API"| SocialFeed
  EventAndProject -->|"event_id via API"| SocialFeed
  ParishSocial -->|"opted-in /p/id & UnifiedPost package"| SocialFeed
  Outbox -->|"verified lifecycle events"| stage2Social
  Consent -->|"deny-by-default visibility"| CommunityProfile
```

## 2. Ecosystem seams that must stay stable

| Seam in `church-cms` | Why Stage-2 Christian Social & companion platforms need it |
|---|---|
| Global user accounts (Twigga CMS identity) vs. tenant `people` | One Ekklesia login across parish portal and ecosystem apps |
| `churches` + `/platform` verification | Institutional trust root for verified church & pastor/ministry pages |
| `memberships` & `participations` | Consent-gated verified affiliation claims (revoked automatically via outbox if ended) |
| `UnifiedPost` / `MemberFeedItem` (`member-home`) | Shared post DTO contract (`pastoral`, `announcement`, `member_post`, reserved `community_post`) |
| `media_assets` variants (`thumb`, `card`, `full`, `blurDataUrl`) | Bandwidth-aware media rendering across parish and social clients |
| `member-posts` moderation & `member_post_reports` | Proven Christian trust, hold-detection, and community safety patterns |
| `Consent` + `directory_opt_in` | Deny-by-default cross-surface visibility |
| `domain_event_outbox` | Async cross-app integration without shared DB coupling |

## 3. Operational parish profile != cross-church `CommunityProfile`

| `church-cms` (Parish-Scoped) | Christian Social Platform (Cross-Church) |
|---|---|
| Operational `Person` + `directory_opt_in` (`DEC-014`) | `CommunityProfile` (`@handle`, public bio, cross-church visibility) |
| `Membership` + `MinistryParticipation` (`church_id`) | Optional consent-gated verified church/ministry badge via API |
| Chronological parish & ministry `UnifiedPost` feed | Cross-church feed, creator/ministry channels, follow graph, DMs |

Do **not** overload `people` or `memberships` with cross-church `@handle`, follower counts, or public social bios.

## 4. Entities reserved exclusively for Stage-2 Christian Social Platform

- `CommunityProfile` (handles, cross-church bio, follower visibility)
- `Follow` / `Connection` graph (member-to-member, member-to-church/ministry across tenants)
- `Conversation` / `DirectMessage` / cross-church group chat
- Cross-church `Story` / live stream rooms / topic discovery
- Platform-wide cross-church trust & safety moderation queues

## 5. Non-negotiable privacy firewall (anti-patterns)

- **Never** share the CMS Twigga Document DB with the Stage-2 social deployable.
- **Never** expose giving, tithes, offerings, pledges, project commitments, partnerships, attendance history, absence notices, pastoral care notes, governance/discipline records, `HouseholdChild` minors, or unconsented phone/email contacts to social or ecosystem clients.
- **Never** use Next.js Server Actions for business operations; keep `/api/v1` + Zod DTOs authoritative.
- **Never** import `next/*`, `react`, or `src/app/**` inside `src/modules/**` — keep modules ready for `packages/*` extraction (`docs/07-backend-extraction.md`).
