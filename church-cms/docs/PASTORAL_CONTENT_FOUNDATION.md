# Pastoral content foundation (Phase 1)

## Distinctions

1. **Content record** (`pastoral_contents`) — editable draft/studio entity (type, body, media links, engagement defaults).
2. **Audience** (`pastoral_content_audiences`) — who may see a publication once live (`all_members` | `organisational_unit`).
3. **Publication lifecycle** — statuses are reserved on the content row; dual-control approve/schedule/publish APIs arrive in Phase 4 via existing `approval_requests` (`subject_type=pastoral_content`).
4. **Private member progress** — not in this schema. Library/history/reflections are person-scoped tables in later phases and must never appear on admin analytics APIs.

## Permissions

`pastoral_content:*`, `pastoral_media:manage`, `pastoral_analytics:read` — see permission catalogue. Seeded on senior pastor, pastoral leadership, church administrator, announcer (comms), and ministry leader (create/upload/read).

## APIs (Phase 1)

- `GET/POST /api/v1/pastoral/contents`
- `GET/PATCH /api/v1/pastoral/contents/:id` (edit only while `draft` or `rejected`)

## APIs (Phase 2)

- `GET /api/v1/pastoral/media` — pastoral media library
- `POST /api/v1/pastoral/media/uploads` — multi-file ready-made upload (detect + dedupe)
- `POST /api/v1/pastoral/contents/from-uploads` — create draft content rows from library assets

Admin UI: `/admin/pastoral` (Upload · Library · Drafts).

## APIs (Phase 3)

- `PATCH /api/v1/pastoral/contents/:id` — snapshots a revision before applying the patch
- `GET /api/v1/pastoral/contents/:id/versions` — list revision metadata
- `POST /api/v1/pastoral/contents/:id/versions/:versionId/restore` — restore a prior snapshot into the draft
- `POST /api/v1/pastoral/contents/:id/duplicate` — copy as a new native draft

Admin UI: `/admin/pastoral` (Create · Upload · Library · Drafts) with type-specific native editor, live preview, and autosave.

## APIs (Phase 4) — publication lifecycle

Dual-control via `approval_requests` (`subject_type=pastoral_content`), mirroring announcements:

- `POST /api/v1/pastoral/contents/:id/submit` — church-wide draft → `pending_approval` + approval request
- `POST /api/v1/pastoral/contents/:id/publish` — direct publish (`pastoral_content:publish`); not while pending
- `POST /api/v1/pastoral/contents/:id/schedule` — `{ scheduledPublishAt }` future ISO → `scheduled`
- `POST /api/v1/pastoral/contents/:id/unpublish` — published/scheduled → `unpublished`
- `POST /api/v1/pastoral/contents/:id/withdraw` — requester cancels pending → `draft`
- `POST /api/v1/pastoral/contents/:id/reject` — approver rejects pending → `rejected`
- Governance `POST /api/v1/approval-requests/:id/decision` applies approve/reject for `pastoral_content`

Admin UI: Drafts status filter + lifecycle actions; Approvals inbox shows pastoral subjects.

## APIs (Phase 5) — Member Home feed

- `GET /api/v1/member/home` — includes `feed: { items, nextCursor }` (pastoral `showInHome` + announcements)
- `GET /api/v1/member/feed?limit=&cursor=` — paginated unified feed
- `GET /api/v1/member/pastoral/contents/:id` — member read of published pastoral content

Feed items carry `source` (`pastoral` | `announcement`) so future member/community posts can join without a rewrite. Due `scheduled` pastoral rows are promoted on feed/read. Member UI: Home feed cards + `/spiritual-growth/:id` reader (hub tab lands in Phase 6).

## APIs (Phase 6) — Spiritual Growth hub

- `GET /api/v1/member/spiritual-growth?category=&q=&limit=` — categories, search, `showInSpiritualGrowth` catalogue
- Categories: For you · Devotionals · Bible verses · Sermons · Pastoral · Programmes (empty until Phase 9) · My library (private slot until Phase 7)
- Bottom nav: **Home · Community · Events · Grow · Profile** (Notifications stays in topbar bell + drawer)
- Member UI: `/spiritual-growth` hub + typed reader (verse card + copy)

## APIs (Phase 7) — Media player + private library

Person-scoped only (no admin list/analytics APIs):

- `GET /api/v1/member/spiritual-growth/library`
- `GET|PUT /api/v1/member/pastoral/contents/:id/activity` — progress (`started` | `in_progress` | `completed`)
- `POST|DELETE /api/v1/member/pastoral/contents/:id/bookmark`
- `PUT /api/v1/member/pastoral/contents/:id/reflection`
- Member content GET now returns playable `media[]` + `activity`

UI: audio/video on reader, persistent mini player in member shell, My Library (continue / bookmarks / completed), private reflections.

## APIs (Phase 8) — Moderated engagement

Restrained reactions (`amen` | `encouraging` | `inspired` | `thankful`), comments + one-level replies, reporting, and staff moderation. Per-publication flags: `reactionsEnabled`, `commentsEnabled`, `repliesEnabled`.

Member:

- `PUT|DELETE /api/v1/member/pastoral/contents/:id/reactions`
- `GET|POST /api/v1/member/pastoral/contents/:id/comments`
- `PATCH|DELETE /api/v1/member/pastoral/contents/:id/comments/:commentId`
- `POST /api/v1/member/pastoral/contents/:id/comments/:commentId/report`
- Content GET includes `engagement` (counts, mine, visible comments)

Admin (`pastoral_content:moderate` or `:publish`):

- `GET /api/v1/pastoral/moderation/reports?status=open`
- `POST /api/v1/pastoral/moderation/reports/:id` — resolve/dismiss (+ optional hide/remove)
- `POST /api/v1/pastoral/moderation/comments/:id` — hide | restore | remove

Studio: Moderate tab + engagement toggles on the content editor. Private reflections remain person-scoped and never appear in moderation or analytics.

## APIs (Phase 9) — Devotional programmes

Programmes reuse `pastoral_content_series` + `pastoral_series_items` with private `member_programme_enrolments`.

Admin:

- `GET|POST /api/v1/pastoral/programmes`
- `GET|PATCH /api/v1/pastoral/programmes/:id`
- `POST /api/v1/pastoral/programmes/:id/publish`
- `POST /api/v1/pastoral/programmes/:id/archive`

Member:

- `GET /api/v1/member/pastoral/programmes`
- `GET /api/v1/member/pastoral/programmes/:id`
- `POST …/enrol` · `POST …/progress` · `POST …/withdraw`
- Spiritual Growth **Programmes** category + `/spiritual-growth/programmes/:id`

Enrolment/progress is person-scoped only.

## APIs (Phase 10) — Notifications + analytics

- Publish (and scheduled promote) writes `pastoral_publication_notices` for Home-visible content
- `GET /api/v1/member/pastoral/notices` · `POST …/notices/:id/read`
- Prefs: `communication_preferences.pastoral_opt_in` via existing preferences API
- Member Notifications inbox merges pastoral notices; topbar unread includes both
- `GET /api/v1/pastoral/analytics` — aggregate totals only (`pastoral_analytics:read`); never lists people, reflections, bookmarks, or enrolments

## Phase 11 — Quality notes

Unit coverage includes policies, engagement schemas, programme schemas, and analytics privacy table guard. Tenant RLS covers new tables. Private spiritual activity remains excluded from admin analytics.

## Phase D — Feed engagement

Home pastoral cards support Amen (tap) / reaction tray (hold), comment sheet, and save-to-library without leaving the feed. Announcements stay notice-only. APIs: `PUT/DELETE …/reactions?view=summary`, existing comments + bookmark routes. Visibility uses `isPastoralVisibleToMember` (not newest-200 list). Smoke: `pnpm db:smoke:feed-engagement`.

## Phase B1 — Media foundation

Fast, private, reliable media for pastoral posts (see `POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`).

- **Range streaming** — `GET /api/v1/media/:id/content` supports `Accept-Ranges` / `206` / `416` so iPhone Safari can seek video/audio. Optional `?size=thumb|card|full` for image variants.
- **Image pipeline** (`sharp`) — auto-orient, strip EXIF/GPS, WebP variants (320 / 720 / 1440), blur placeholder in `media_assets.metadata`. Failures keep the original and mark `processing_status=failed`.
- **Resumable uploads** — `POST /api/v1/pastoral/media/upload-sessions`, `PUT …/chunks/:index`, `GET …/:id`, `POST …/complete` (5 MiB chunks, 24h expiry). Files ≤ 8 MB still use single-request upload.
- **YouTube** — content media may use `{ role: 'video', external: { url } }`; stored as provider/id/url; member reader uses a lite nocookie facade.
- **Video poster / duration** — client helper extracts duration + poster; duration stored on `media_assets.duration_seconds` (≤ 4h).
- **Verify** — `pnpm twigga:verify` against a running app

## Persistence

Pastoral documents now live in Twigga Document DB under `churches/{churchId}/…`. The SQL files below are the earlier schema history.

- `drizzle/0045_pastoral_content_foundation.sql` — domain tables + `announcement_reads` RLS
- `drizzle/0046_pastoral_media_library.sql` — media_assets filename/hash/dimensions/processing metadata
- `drizzle/0047_member_spiritual_library.sql` — bookmarks, progress, reflections (+ RLS)
- `drizzle/0048_pastoral_engagement.sql` — reactions, comments, comment reports (+ RLS)
- `drizzle/0049_pastoral_programmes_notifications.sql` — programme enrolments, publication notices/reads, series duration + pastoral opt-in
- `drizzle/0050_media_pipeline.sql` — pastoral media alt/aspect/focal/poster/external + `media_upload_sessions` (+ RLS)
- `drizzle/0051_pastoral_composer.sql` — venues, translations, ministry tags, authoring/event/venue/share/primary_language
- `drizzle/0052_pastoral_preview_tokens.sql` — staff preview links (`token_hash`, `expires_at`, `revoked_at`) + RLS

## Composer & preview (Phases B2–B3)

- Full-page composer: `/admin/pastoral/compose/[id]` (studio Create/Edit).
- Shared reader chrome: live `/spiritual-growth/[id]` and preview both mount `ReaderBodyView` from `_ekklesia/member-surfaces`.
- Preview DTO: `GET /api/v1/pastoral/contents/:id/preview-dto?locale=`
- Preview links: `POST/GET …/preview-links`, `DELETE /api/v1/pastoral/preview-links/:linkId`, staff page `/preview/[token]` (`noindex`, 24h SHA-256 tokens).
- Smoke: `pnpm db:smoke:pastoral-composer`, `pnpm db:smoke:pastoral-preview`
- Meta row 24 / visual parity: code Match (shared surfaces); browser side-by-side UAT still required before treating as fully signed off.

## Templates & verse cards (Phase B5)

- Built-ins: `src/modules/pastoral/templates.ts` (7 starters).
- Church templates: `pastoral_templates` (0053), `GET/POST /api/v1/pastoral/templates`, `PATCH/DELETE …/templates/:id`; payload never stores audience/event/venue/schedule.
- Composer Start gallery (Built-in | Our templates) + Save as template; Media step verse card designer.
- Smoke: `pnpm db:smoke:pastoral-templates`

## Share sheet (Phase C)

- `pastoral_share_events` (0054): channel only — **no person column**; RLS. Channel CHECK + `pastoral_share_rate_limits` in 0055 (rate table is operational-only, not analytics).
- Public entry `/p/[contentId]`: sign-in return → audience check → reader; OG = church name + “Shared from {church} on Ekklesia” + logo via public `/api/v1/public/pastoral/share-og-image/:id` (never title/body/media; never auth `/media`). Helper: `pastoral_share_og()`.
- Member APIs: `POST …/share-events`, `GET …/share-context`, `GET …/share-link`; respects `share_enabled`.
- UI: Share on PostCard + reader (`ShareSheet`: copy / WhatsApp / native; record after action).
- Analytics: `engagement.sharesByChannel`.
- Smoke: `pnpm db:smoke:pastoral-sharing`

## Member posts (Phase E)

- Opt-in church setting `memberPosts` (default **off**): audience, dailyLimit, holdLinks, keywords.
- Permission `member_posts:moderate` (senior pastor / pastoral leadership / church administrator).
- Tables in `0056_member_posts.sql` (+ notices): pending → published|declined|removed; images max 4; reactions/comments/reports; RLS.
- Safeguarding: active member, DOB present and ≥18, daily limit; links/keywords held for review.
- Feed: `member_post` source, person author, “Member post” badge, `showCounts: false`.
- UI: Home composer + `/my-posts`; Studio Moderation member-posts panels (pending / reports / settings).
- Smoke: `pnpm db:smoke:member-posts`

## Posts, Planner & live edit (Phase B4)

- List: `GET /api/v1/pastoral/contents` supports `status` (comma list), `from`/`to`, `authoringUnitId`, `q`, cursor; returns cover thumb, audience summary, surfaces; cursor under `meta.nextCursor`.
- Live edit: `PATCH /api/v1/pastoral/contents/:id/live` (`pastoral_content:publish`); stamps `editedAt` only here; audit `pastoral_content.live_edited`; no member notification; no composer autosave on live posts. Risky changes → `409 requires_approval`.
- Diff: `GET …/versions/:a/diff/:b`. Composer Versions panel (compare + restore picker) + Request change (unpublish → edit → submit).
- Studio tabs: Posts + Planner (week/month; drag opens confirm Reschedule dialog).
- Members: “Edited” when `editedAt > publishedAt`.
- Smoke: `pnpm db:smoke:pastoral-live-edit`


Local media store remains under `.data/media` (pilot). Object storage / signed uploads are a later hardening step.
