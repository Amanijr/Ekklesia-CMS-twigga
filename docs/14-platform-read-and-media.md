# 14 — Platform read model, indexes, APIs, and high-quality images

**Status:** Binding for Stage-1 `church-cms` (member, staff admin, `/platform`).  
**Read with:** [`13-ecosystem-and-social-platform-vision.md`](13-ecosystem-and-social-platform-vision.md), [`church-cms/docs/MEMBER_FEED_POST_MODEL.md`](../church-cms/docs/MEMBER_FEED_POST_MODEL.md), [`church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`](../church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md).

Composer/feed UX is already shipped. This document is the **read/performance/media** constitution: how we query Twigga, what JSON each screen may carry, and how originals vs WebP variants are served.

**Out of scope:** Stage-2 social graph/DMs; HLS video; Redis; ML ranking; giving/care/children in social DTOs.

---

## Speed target (binding)

Conditions: signed-in member, church identity already in TTL cache, mid-range phone, ~1.6 Mbps / ~150 ms RTT (3G-class). Not first-ever session after deploy.

- **T0–~1s:** Home is **usable** — greeting, church chrome, next-service card, shortcuts (`/auth/me` + slim `/member/home`). Must not wait on feed merge, 30 events, or original images.
- **Next request:** first feed cards (`/member/feed`) with **card** WebP + blur.
- **On open post:** `full` 1440 WebP only then.
- **Admin:** dashboard KPIs from **one** `/admin/home` GET (warm tenant cache).

This is **time-to-usable-shell**, not zero network or zero JS. Cold cache and opening a post may take longer.

---

## Indexes (first backend lever)

Twigga Document DB is not Postgres. Unindexed `:runQuery` often returns the **first page** and ignores `filters`/`orderBy`. Speed comes from:

1. **Composite indexes** on every equality + sort pair we query (`POST /databases/{id}/indexes`).
2. **In-memory verify** of filters until `:runQuery` is proven (never trust “first page is the match”).
3. **Get-by-id** and **write-time cards** so hot reads do not scan.

Canonical index list: [`church-cms/src/platform/twigga/indexes.ts`](../church-cms/src/platform/twigga/indexes.ts) `CHURCH_QUERY_INDEXES`. `ensureChurchQueryIndexes(churchId)` registers them once per process on first tenant read.

| Collection | Fields | Why |
| --- | --- | --- |
| `pastoral_contents` | `status` + `publishedAt` / `updatedAt` | Studio + feed |
| `member_posts` | `status` + `publishedAt`; `personId` + `createdAt` | Feed + my posts |
| `member_feed` | `publishedAt` | Fan-out list |
| `media_assets` | `contentSha256` | Dedupe (still match in memory) |
| `announcements` | `status` + `publishedAt` | Home notices |
| `events` | `status` + `startsAt` | Next service / admin |
| `people` | `deletedAt` + `createdAt` | Directory |
| `memberships` | `status` + `effectiveFrom`; `personId` | Admin KPIs, self |
| `participations` | `personId` + `status` | Affiliations |
| `organisation_users` | `userAccountId`; `personId` | Auth/session |
| `organisational_units` | `status` | Ministries KPI |
| `approval_requests` | `status` + `createdAt`; `subjectType` + `subjectId` | Dashboard pending |
| `offerings` | `status` + `serviceDate` | Finance KPI |
| `journals` | `status` + `postedAt` | Ledger lists |
| `attendance_sessions` | `eventId`; `status` | Sunday capture |

Indexes **do not** replace slim payloads or card WebP. An indexed original 12 MP file is still slow on 3G.

---

## Locked decisions

1. Write-time list cards; read-time get-by-id. Lists do not join people/media/engagement on the hot path.
2. Split boot vs content. First paint must not wait for feed enrichment.
3. One card document per feed item: `churches/{churchId}/member_feed/{source}_{sourceId}`.
4. Original image is a **write** artifact. Lists never include original or `variants.full`. Missing variants block publish (or show processing); sized GET does not fall back to the master.
5. Cursor pagination; default 20, max 50. No `limit=500` in request handlers.
6. Twigga: indexes + in-memory filter until query is proven.
7. Cache: tenant TTL for church identity/settings only. Never cache giving, care, or per-member feed in a shared bucket.
8. Privacy firewall unchanged.
9. Tiny Conventional Commits; one phase per PR when splitting.

---

## Payload budgets

- `/api/v1/auth/me`: identity + permissions + church id/name/logo ids (no feed, no events).
- `/api/v1/member/home`: greeting inputs, **one** next-service card, shortcuts, **no** heavy feed merge (feed is the next request).
- `/api/v1/member/feed`: 6–10 cards; card URL + blur; extra carousel slides may be card-sized.
- `/api/v1/admin/home`: KPI numbers + 5 upcoming + 5 pending approvals.
- Media variants: `Cache-Control: private, max-age=86400, immutable`. Original only for staff download (no `size`).

---

## Images

Pipeline: thumb 320 / card 720 / full 1440 WebP + `blurDataUrl`. Never upscale. Strip EXIF/GPS.

| Surface | Size |
| --- | --- |
| List / Home / avatars | `thumb` or `card` |
| Viewer / reader | `full` |
| Edit / download | original (staff) |

`GET /api/v1/media/:id/content?size=thumb|card|full` — unknown/missing requested size is **not** the original.

---

## Target APIs

- Slim `GET /member/home` (no 30-event scan).
- `GET /member/feed` reads `member_feed` ordered by `publishedAt`.
- `GET /admin/home` for staff dashboard (one GET).
- Platform overview stays **counts**, not full directories.

Promote-due scheduled pastoral is a **write** job, not a GET side effect.
