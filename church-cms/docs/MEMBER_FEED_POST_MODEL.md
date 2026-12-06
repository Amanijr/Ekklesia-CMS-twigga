# Member feed — unified Post model (Phase A)

## Goal

Home consumes one **Post** DTO for pastoral content and announcements so later member/community posts can join the same feed without a rewrite.

## Contract (`MemberFeedItem` / `UnifiedPost`)

| Field | Purpose |
|---|---|
| `key` / `source` / `sourceId` | Stable identity (`pastoral:…`, `announcement:…`) |
| `contentType` / `status` | Type + lifecycle (`published` on feed) |
| `title` / `summary` / `bodyPreview` | Card copy |
| `author` | `{ label, kind }` — church / ministry / person / system |
| `media[]` | Cover + attachments with `url` + `kind` (+ B1 fields below) |
| `audience[]` | `all_members` \| unit-scoped |
| `surfaces[]` | `home` · `spiritual_growth` · `notifications` |
| `engagementPolicy` | reactions / comments / replies / share flags |
| `engagement` | Aggregate counts + `myReaction` + `saved` + `showCounts` (bookmark flag is viewer-private; never person-identifying) |

### Media fields (Phase B1)

Each `media[]` item may include:

| Field | Purpose |
|---|---|
| `variants.{thumb,card,full}` | Viewport-sized WebP URLs (`?size=`) |
| `blurDataUrl` | Tiny placeholder while the real image loads |
| `altText` / `aspect` / `focal` | A11y + crop/object-position |
| `posterUrl` / `durationSeconds` | Native video chrome |
| `external.{provider,id,url}` | YouTube (and future providers) |

When variants are missing, clients fall back to `url` (original). Feed enrichment batch-loads asset metadata (no N+1).

Storage stays split (pastoral tables + announcements). Unification is at the feed/DTO layer.

## APIs

- `GET /api/v1/member/home` — `feed.items` use the Post shape
- `GET /api/v1/member/feed` — same items + cursor

## UI

Home pastoral cards use shared `PostCard`: Amen / reaction tray, comment sheet, share (when `engagementPolicy.shareEnabled`), save-to-library, soft counts when `showCounts`. Announcements stay notice-style (no action row). Share uses `/p/{id}` (audience-gated); no in-app repost.

## Staff preview (Phase B3)

Composer and phone preview reuse the same `mapPastoralToUnifiedPost` mapper via `GET /api/v1/pastoral/contents/:id/preview-dto?locale=en|sw` (any content status; staff `pastoral_content:read`).

Shared presentational surfaces live in `src/app/_ekklesia/member-surfaces/` (`PostCardView`, `ReaderBodyView`, `SpiritualGrowthTileView`, `NotificationRowView`) so admin preview matches member chrome. The live pastoral reader mounts `ReaderBodyView` with interactive action/footer slots; preview leaves those empty and keeps engagement disabled. When `editedAt` is set after a publisher live edit, card and reader show an “Edited” label (tooltip with the edit time).

Private 24h phone links: `POST /api/v1/pastoral/contents/:id/preview-links` stores SHA-256 only; `GET /api/v1/pastoral/preview/:token` requires signed-in same-church staff; `DELETE /api/v1/pastoral/preview-links/:linkId` revokes. Page `/preview/[token]` is `noindex`.

## Reserved

`member_post` is emitted from Phase E when `memberPosts.enabled` is on (moderated, `author.kind = person`, badge “Member post”, `engagement.showCounts = false`). `community_post` remains reserved.
