# Ekklesia Posting & Feed — Implementation Guidance Plan

Status: **Approved plan** — Phase A shipped · Phase B1 shipped · Phase D shipped · Phase B2 shipped · Phase B3 shipped · Phase B4 shipped · Phase B5 shipped · Phase C shipped · **Phase E shipped** (awaiting product review before F).
Owner: Product + Engineering. Last updated: 2026-12-04.

This is the single source of truth for the Meta-inspired posting, viewing and engagement work. It starts from the research, records every decision, and gives step-by-step build guidance for every phase. Nothing in a phase is "done" until its checklist in this document is ticked.

Current persistence is Twigga Document DB and Twigga Object Storage (ADR-0005). Migration numbers in the phase records are historical. New posting work stores documents under `churches/{churchId}/…` and does not add SQL migrations.

---

## Contents

1. Purpose and scope
2. Research summary — how Facebook and Instagram handle posts
3. Ekklesia today — inventory, gaps and known bugs
4. Product principles — borrow, adapt, skip
5. Decisions log
6. Target architecture
7. Engineering standards that apply to every phase (Definition of Done)
8. Phase-by-phase implementation steps
   - Phase A — Unified Post model (shipped)
   - Phase B1 — Media foundation
   - Phase D — Feed engagement
   - Phase B2 — Composer
   - Phase B3 — Real preview
   - Phase B4 — Posts list, Planner, live edit
   - Phase B5 — Templates
   - Phase C — Share sheet
   - Phase E — Member posts
   - Phase F — Highlights rail
9. Meta benchmark checklist (master)
10. QA and UAT scripts
11. Rollout, operations and rollback
12. Deferred items and future work
13. Glossary
14. Sources

---

## 1. Purpose and scope

### 1.1 Goal

Give Ekklesia a calm, beautiful, reliable way for the church to **prepare, publish, show and respond to posts**, adapting the proven Facebook/Instagram/Meta Business Suite patterns to a church context.

> **Ecosystem context (`DEC-035`):** Phases A–F of this plan form **Stage 1 (Congregation Social Layer)** of Ekklesia's broader ecosystem roadmap — deliberately proving unified post contracts (`UnifiedPost`), moderated member UGC (`member-posts`), media variants, and calm viewer/comment UX inside `church_id`-isolated congregations so those modular building blocks can later power **Stage 2: the standalone Christian Social Media Platform** on top of Ekklesia's identity and APIs. See [`../../docs/13-ecosystem-and-social-platform-vision.md`](../../docs/13-ecosystem-and-social-platform-vision.md).

### 1.2 In scope

- Official church posting (pastoral content: sermons, devotionals, verses, prayer, studies, ministry publications) and announcements on the member feed.
- Staff composer: media, words, audience, surfaces, preview, drafts, scheduling, approvals, templates, live edits.
- Member viewing: Home feed cards, reader, Spiritual Growth.
- Member engagement: restrained reactions, comments, save, share.
- Media: images, short video, audio, YouTube links — fast on slow networks and privacy-safe.
- Member posts (gated, moderated) and a highlights rail (optional) — later phases.

### 1.3 Out of scope (whole programme)

- Engagement-ranked / ML feed, suggested content from outside the church, ads.
- Public social graph, follower counts, direct messages.
- Reels-style autoplay video feed.
- Native mobile apps, external social cross-posting (Facebook/Instagram APIs).
- Adaptive-bitrate video transcoding (deferred until object storage).

---

## 2. Research summary — how Facebook and Instagram handle posts

Meta runs one pipeline: **Create → Prepare → Publish → Distribute → View → Engage → Redistribute → Moderate → Measure**. Each stage has its own UX.

### 2.1 Create and prepare (composer)

**Instagram**
1. Tap **+ → Post**; pick 1–20 photos/videos (carousel).
2. **Frame**: pinch/drag crop; what you see is what publishes. Feed range 1.91:1 → 3:4. All carousel items share the first item's aspect; drag to reorder.
3. **Edit** (skippable): filters + sliders (brightness, contrast, structure, warmth, saturation, highlights, shadows, vignette, perspective). In carousels one filter applies to all unless you tap a single image.
4. **Enrich**: caption, tag people, location, music, alt text; **invite collaborators** (up to 5; co-author after they accept).
5. **Advanced**: turn off comments, hide like count, also share to Facebook.
6. **Audience** chosen last (e.g., Close Friends), then **Share**.
7. **Drafts**: offered only after a change; stored **on device only**; lost on uninstall. Leaving prompts Save draft / Discard.

**Facebook**
1. Starts from "What's on your mind?" — text first; what you add decides the format.
2. Add-ons row: photo/video, tag people, check in, feeling/activity, event, music, GIF, fundraiser, live, Meta AI image.
3. **Coloured background** for short text-only posts (≤130 chars; not with media/links).
4. **Audience selector at the top** next to your name. First post defaults to **Friends** because over-sharing is worse than under-sharing.
5. Desktop: editor left, **live preview** right. 2025 redesign: popular tools visible, advanced one tap away; audience and cross-post settings prominent.

**Meta Business Suite (organisations)**
1. **Post to** destinations (Page / Instagram / Group) → media → **per-destination text** → **per-destination preview**.
2. **Publish / Schedule / Finish later** (server drafts, available on any device).
3. Content tab: Published · Scheduled · Drafts · Expiring · Expired; **Planner** calendar (week/month).
4. **Active times** suggest posting times from the last 7 days of follower activity.
5. Almost no AI writing help in the everyday composer (AI mainly in ads).
6. **Task access** roles: Content · Community activity · Messages · Insights · Ads — least privilege.

**Backend publishing (Instagram Graph API)**
- Two-step: create a **media container** → `media_publish`.
- Carousel = up to 20 child containers, counts as one post.
- Containers **expire after 24h**; limit 400 containers / 24h; ~100 publishes / rolling 24h.
- **Resumable uploads** for large video on unstable networks.
- **Partial success** reported (e.g., caption not attached) — reconcile, don't fail.

### 2.2 View (feed and post)

**Instagram post anatomy** (canonical Meta feed structure for Ekklesia Home)
1. Header: avatar, bold name, relative time, ⋯.
2. Media edge-to-edge, 1:1–4:5 (default **4:5** when unknown); **no overlays** except carousel counter "1/5" and dots.
3. Action row: Amen, comment, share (left) · save (right) — identical on every actionable post.
4. Soft response count (official posts only; never on member posts).
5. Caption, bold author inline, 2-line clamp + "more".
6. "View all N comments" when comments enabled.

**Visual references (product):** Instagram feed card (avatar · 4:5 media · actions · social proof · caption) and Facebook post card (header hierarchy · media mass · compact counts). Ekklesia follows **Instagram order**; Facebook informs hierarchy only. Brand stays ivory / charcoal / champagne gold — not IG dark mode or FB blue Follow/verified.

**Shipped alignment:** `PostCardView` uses this order and default 4:5; soft counts + comment teaser wired from feed engagement DTO.

**Feed ordering**
- Facebook: inventory → signals → predictions (100+ models) → score; diversity (no two videos in a row); then recommendations and ads.
- Instagram also offers **Following** (chronological, no suggestions, last 30 days) and **Favorites** (up to 50 accounts, own feed + boosted).

**Stories**
- Tray of avatar rings: gradient = unseen, grey = seen, green = Close Friends.
- Full-screen viewer; segmented progress; tap right ⅔ next, left ⅓ back; hold to pause; swipe down to close.
- Seen = actually shown on screen (not preloaded); tray rings update optimistically.

**Slow networks (Facebook Lite / Android work)**
- ~200-byte blurred preview first, then progressive refinement.
- WebP (25–35% smaller than JPEG); request images at **viewport size**, not full resolution.
- Cache tuning; data usage attributed and measured per feature.
- Simplified home for less experienced users.

### 2.3 Engage

- **Reactions extend Like**: tap = default; long-press/hover = full set. Set kept small (Confused and Yay dropped; Care added later for support). Each reaction must be unique and universally understood. Research: more options add friction.
- **Double-tap** to like with heart burst + haptic.
- **Comments**: one reply level ("View replies"), pin up to 3, **hide silently** (commenter not told), restrict, turn off, limit who can comment, hidden-words filter, bulk delete (25).
- **Like counts**: hiding them had no overall wellbeing effect in Meta's tests but helped comparison-prone people → made **optional**; authors can hide before posting.
- **Save**: bookmark on the right; long-press to add to a **private** named collection.

### 2.4 Redistribute (share)

- **Share sheet** (paper plane): send to people, add to story (linked sticker), copy link, WhatsApp shortcuts, OS share. Author not notified of DM sends.
- **Repost** (Aug 2025): credited to original, optional note, creator can disallow, Reposts tab.
- **Audience carries through**: private-post links only open for allowed viewers.

### 2.5 Moderate (Facebook Groups)

- **Post approval** → Pending queue.
- **Admin Assist**: automatic rules (decline spam, links, reported content) with **feedback to author to edit and resubmit**.
- **Keyword alerts**, spam folder.
- Guidance: review pending posts quickly so members feel heard.

### 2.6 What makes it beautiful (UX principles)

1. Content is the hero; chrome is thin and repeated identically.
2. One consistent action row → muscle memory.
3. Progressive disclosure: common tools visible, advanced one tap away.
4. Instant feedback: optimistic toggles, micro-bounce, haptics.
5. Audience always visible while composing and on the published post.
6. Safe defaults; prevent accidental over-sharing.
7. Calm typography: ~14px, bold inline names, clamped captions.

---

## 3. Ekklesia today — inventory, gaps and known bugs

### 3.1 Already built

| Area | What exists |
|---|---|
| Content | `pastoral_contents` with 9 types, type-specific fields, `showInHome`, `showInSpiritualGrowth`, engagement flags |
| Lifecycle | draft → pending_approval → approved/rejected → scheduled → published → unpublished/archived; dual control via `approval_requests` |
| Editing | Native editor dialog, live text preview, autosave, versions + restore, duplicate |
| Media | Pastoral upload (detect type, SHA-256 dedupe), library, kinds cover/audio/video/attachment; local store `.data/media` |
| Audience | `pastoral_content_audiences` (`all_members` / `organisational_unit`) — API only |
| Feed | Phase A unified Post DTO (`MemberFeedItem`) for pastoral + announcements; cursor pagination |
| Member | Reader, media player, private library (bookmarks, progress, reflections), programmes |
| Engagement | Reactions (amen/encouraging/inspired/thankful), comments + one reply level, reports, staff moderation |
| Notifications | Publication notices + reads; pastoral opt-in |
| Analytics | Aggregate only (`pastoral_analytics:read`) |

### 3.2 Gaps

| Area | Gap |
|---|---|
| Composer | No media/cover picker and no audience picker in the editor UI; plain checkboxes; 870-line dialog |
| Preview | Generic panel, not the real member card/reader |
| Templates | None |
| Editing live | Only `draft`/`rejected` editable; typo fix requires unpublish |
| Images | No variants, no blur placeholder, no alt text, no crop/focal point, EXIF/GPS not stripped |
| Video | No poster, manual duration, no resumable upload, no YouTube embed |
| Feed actions | Reactions/comments/save only on the detail page |
| Share | None |
| Authoring identity | Always "church"; no "post as ministry" |
| Languages | One language per post |
| Links | No event / ministry tag / venue on posts; no venues table (events store `location` text) |
| Member posts | Reserved source only |

### 3.3 Known bugs (fix inside the phases noted)

1. **Video/audio cannot stream** — `GET /api/v1/media/:id/content` loads the whole file and returns 200 with no `Range` support. iOS Safari requires byte ranges for video; seeking is impossible. **Fix in B1.**
2. **Visibility check limited to 200** — `assertPublishedVisible` (engagement) and `assertContentVisible` (member library) load the newest 200 visible posts and search them. Slow per tap, and posts older than the newest 200 return 404. **Fix in D.**
3. **Heavy reaction response** — setting a reaction returns the full engagement payload (up to 200 comments). **Fix in D** (summary mode).

---

## 4. Product principles — borrow, adapt, skip

**North star:** Home is a calm spiritual feed, not a social network. Two lanes: **official** (church/ministry) and **member** (moderated, never looks official). Aligns with PRODUCT.md: "Prefer shareable church moments over feeds-for-feeds-sake."

**Compose north star (Meta-simple):** Default create path is a short shared pipeline — **Pick → Edit → Caption → Share** — for both staff Quick Post and member posts. Full Pastoral Studio remains Advanced (templates, verse cards, programmes, planner), not the Create entry. Leave mid-flow offers **Discard** or **Save as draft** (staff); members Discard only (no member draft API).

**Borrow**
- Meta short compose pipeline (media-first + light edit + caption + one CTA).
- Leave → Discard / Save draft.
- Composer stages; preview beside editor; Publish/Schedule/Draft; Planner.
- Post anatomy; one consistent action row; caption clamp.
- Tap = default reaction, long-press = set.
- Comment one-level threading; quiet hide; per-post comment controls.
- Save to private collection (Spiritual Library).
- Share sheet with copy link + WhatsApp + OS share; audience carries through links.
- Pending queue with feedback for member posts.
- Slow-network image techniques.
- Least-privilege staff roles.

**Adapt**
- Like counts → soft counts on official posts; none on member posts.
- Per-destination text → per-language text (English / Swahili).
- Posting as a Page → "Post as" Church or a ministry.
- Coloured text posts → verse card designer.
- Stories → 24h church/ministry highlights (optional).
- Tag people/check-in → link event, ministry tags, church venue (no tagging members).
- Following feed → newest-first by default; "My ministries" filter later.
- Edit stage: crop, rotate, brightness, contrast, warmth + small tasteful presets (decision 13)—not a filter marketplace.

**Skip**
- Engagement-ranked feed, suggested content, ads.
- Autoplay video, Reels.
- Follower counts, DMs, public social graph.
- Instagram-style filter packs / beauty AI / AR.
- Double-tap to react (conflicts with tap-to-open; accidental reactions).
- Member repost of everything.

### 4.1 Quick Post checklist

- [x] Section 4 north star: calm feed + Meta-simple compose (incl. Edit + Discard/Save draft)
- [x] Shared Quick Post shell (`_ekklesia/compose`): Pick → Edit → Caption → CTA
- [x] Media editor: crop · rotate · brightness/contrast/warmth · presets; client bitmap → B1 upload
- [x] Pastoral Create → `/admin/pastoral/quick`; Full Studio via More options → `/compose/new`
- [x] Member Home uses same chrome → member APIs (Discard only; no drafts)
- [ ] Phone UAT: pick → edit → caption → share under ~45s; exit Discard / Save draft

---

## 5. Decisions log

| # | Decision | Choice |
|---|---|---|
| 1 | Feed order | Newest-first; no ranking |
| 2 | Counts | Soft counts on official posts; none on member posts |
| 3 | Reaction UX | Tap = Amen; long-press opens all four |
| 4 | Share first cut | Copy link + WhatsApp + OS share; no in-app repost |
| 5 | First phase after A | B1 media foundation, then D, then rest of B |
| 6 | Editing published posts | Live edits by publishers; "Edited" label + revision + audit; widening audience or changing type → re-approval |
| 7 | Video | YouTube/link embed for full services; native upload for short clips |
| 8 | Templates | Built-ins + church-saved + verse card designer |
| 9 | Composer shape | Full page with live phone preview |
| 10 | Post as | Church or own ministries, permission-scoped |
| 11 | Co-authored posts | Deferred |
| 12 | Languages | Optional "Add Swahili version" per post; member sees own language with fallback |
| 13 | Image editing | Crop, rotate, brightness, contrast, warmth only |
| 14 | Post links | Event, ministry tags, church venue (giving fund/project not linked) |
| 15 | Resumable uploads | Included in B1 (Meta parity for unstable networks) |
| 16 | Double-tap react | Skipped |
| 17 | Venues | New `church_venues` list managed in Settings |
| 18 | Member posts | Off by default; under-18s cannot post |

Any change to this table needs an explicit product decision recorded here.

---

## 6. Target architecture

### 6.1 Storage stays split, unification at the DTO

- Official posts: `pastoral_contents` (+ media, audiences, translations, tags).
- Announcements: messaging `announcements`.
- Member posts (E): `member_posts` (+ media, reactions, comments, reports).
- Highlights (F): `pastoral_highlights`.
- Feed assembler (`src/modules/member-home/feed.ts`) maps each source into one **Post** DTO (`MemberFeedItem` / `UnifiedPost`).

### 6.2 Post DTO (target shape after all phases)

```
key, source ('pastoral' | 'announcement' | 'member_post'), sourceId
contentType, status, editedAt
title, summary, bodyPreview, language
author { label, kind ('church'|'ministry'|'person'|'system'), unitId?, logoUrl? }
media[] { id, role, kind, url, variants{thumb,card,full}, blurDataUrl, altText,
          aspect, focal{x,y}, posterUrl, durationSeconds, external{provider,id,url} }
audience[], surfaces[]
links { event?{id,title,startsAt}, venue?{id,name}, ministryTags[] }
engagementPolicy { reactionsEnabled, commentsEnabled, repliesEnabled, shareEnabled }
engagement { reactionTotal, commentTotal, myReaction, saved, showCounts }
href, publishedAt
```

### 6.3 Data flow

```
Staff composer ──► pastoral API ──► pastoral tables ──► approvals/schedule ──► published
                       │                                                     │
                 media pipeline (B1)                                 notices + feed
                                                                             │
Member Home/Reader ◄── feed assembler (Post DTO) ◄───────────────────────────┘
        │
        └─► reactions / comments / save / share APIs ─► engagement tables ─► aggregate analytics
```

---

## 7. Engineering standards — Definition of Done (every phase)

### 7.1 Tenancy and security
- [ ] Every new posting collection lives under `churches/{churchId}/…`, carries `churchId`, and has a cross-church test.
- [ ] Every query scoped by session `ctx.churchId`; no Server Actions for business operations.
- [ ] Policies enforced in module `policies.ts`; routes use `withApiHandler`.
- [ ] Inputs validated with zod `.strict()` schemas.

### 7.2 Permissions
- [ ] Reuse: `pastoral_content:read|write|upload|publish|approve|schedule|moderate`, `pastoral_media:manage`, `pastoral_analytics:read`.
- [x] Only new code in this programme: `member_posts:moderate` (Phase E), added to `permission-catalogue.ts`, seeded roles and SoD tests.

### 7.3 Audit and privacy
- [ ] Audit: publish, unpublish, live edit, approval changes, moderation, template create/archive, preview-link create/revoke, member-post decisions.
- [ ] No person-level data in analytics; share events store no person.
- [ ] Private member activity (bookmarks, progress, reflections, highlight views) never exposed to staff APIs.
- [ ] Synthetic seed data only; no real PII in fixtures or screenshots.

### 7.4 Internationalisation
- [ ] Every new string in `messages/en.json` and `messages/sw.json`.
- [ ] `pnpm i18n:check` passes.

### 7.5 Accessibility
- [ ] All actions keyboard-operable; visible focus (`focus-ring`).
- [ ] Icon buttons have accessible names; toggles use `aria-pressed`.
- [ ] Long-press always has a keyboard/menu alternative.
- [ ] `prefers-reduced-motion` respected.
- [ ] Images have alt text (decorative = empty alt).

### 7.6 Performance budgets (slow networks)
- [ ] Home card image ≤ ~60 KB (720px WebP).
- [ ] No autoplay; media lazy-loaded; video `preload="metadata"`.
- [ ] Fixed aspect boxes (no layout shift).
- [ ] Feed enrichment batched (no N+1 queries).

### 7.7 Quality gates
- [ ] `pnpm typecheck`
- [ ] `pnpm lint`
- [ ] `pnpm test`
- [ ] `pnpm i18n:check`
- [ ] Relevant `db:smoke:*` scripts (add a new smoke script per phase where there are DB flows)
- [ ] Browser check at 390×844 (phone) and desktop
- [ ] Meta benchmark checklist for the phase (Section 9)
- [ ] Docs updated: `docs/PASTORAL_CONTENT_FOUNDATION.md`, `docs/MEMBER_FEED_POST_MODEL.md`, `docs/UAT_CHECKLIST.md`, this plan's status
- [ ] **Stop for product review before the next phase**

**B1 gate record (2026-12-03):** `typecheck` · `i18n:check` · `test` (401) · `db:smoke:pastoral-media` · Meta rows 1–3, 6, 8, 10 done · docs updated. Full-repo `pnpm lint` still fails on pre-existing React Compiler debt (B1 media/pastoral modules lint clean). Phone/desktop browser UAT steps 1–5 pending product sign-off (see `UAT_CHECKLIST.md`).

**D gate record (2026-12-03):** `typecheck` · `i18n:check` · `test` · `db:smoke:feed-engagement` (DB react persist when seed present) · Meta rows 11–12, 14–15, 18–19 done · PostCard menu/save-link/motion CSS closed · docs updated. Browser UAT pending. **Stop for product review before Phase B2.**

**B2 gate record (2026-12-03):** `typecheck` · `i18n:check` · `test` (421) · `db:migrate:local` (0051) · `db:seed:venues` · `db:smoke:pastoral-composer` · Meta rows 4–5, 16, 20–23, 25–27 advanced · full-page composer + studio Create/Edit wiring · member locale/links · docs updated. Device UAT pending. Advanced crop/focal/library picker and venues Settings UI remain lighter than the written ideal. **Stop for product review before Phase B3.**

**B3 gate record (2026-12-03):** `typecheck` · `i18n:check` · preview tests (hash/expiry/wrong-church/revoke + DTO locale parity) · `db:migrate:local` (0052) · `db:smoke:pastoral-preview` · Meta row 24 provisional (code Match; browser side-by-side UAT pending) · shared surfaces + live reader mounts `ReaderBodyView` · composer phone preview + 24h staff preview links · foundation/feed docs updated. Device UAT still open. **Stop for product review before Phase B4.**

**B4 gate record (2026-12-03):** `typecheck` · `i18n:check` · live-edit / list / planner permission tests · `db:smoke:pastoral-live-edit` · Meta rows 28–29 · Posts + Planner studio tabs · `PATCH …/live` + version diff · member “Edited” label · docs updated. Device UAT pending. **Stop for product review before Phase B5.**

**B5 gate record (2026-12-03):** `typecheck` · `i18n:check` · template/schema/verse-card tests · `db:migrate:local` (0053) · `db:smoke:pastoral-templates` · Meta row 31 · built-ins + church templates API · composer gallery + Save as template · verse card designer · Studio Templates tab · docs updated. Device UAT / screenshot pending. **Stop for product review before Phase C.**

**C gate record (2026-12-04):** `typecheck` · `i18n:check` · sharing unit tests · `db:migrate:local` (0054) · `db:smoke:pastoral-sharing` · Meta rows 33–35 · `/p/[id]` + OG (church branding only) · share-events API (no person) · Share sheet on card/reader · analytics `sharesByChannel`. Device UAT pending. **Stop for product review before Phase E.**

**E gate record (2026-12-04):** settings `memberPosts` off-by-default · `member_posts:moderate` · migration `0056` · eligibility/holds · member + moderation APIs · feed `member_post` mapper (`showCounts: false`) · Home composer + `/my-posts` · Studio Moderation member-posts panels · `db:smoke:member-posts` · Meta rows 36–37. Device UAT pending. **Stop for product review before Phase F.**

**C review gap-close (2026-12-04):** public share-og-image route · `0055_pastoral_share_hardening` (channel CHECK + DB rate limits) · WhatsApp records after open · `classifyShareLinkAccess` tests · E/F migrations renumbered to 0056/0057.

### 7.8 Persistence
- [ ] Persist new posting documents under `churches/{churchId}/…` and verify with `pnpm twigga:verify` when the app is running.
- [ ] Keep church-owned posting documents filtered by session `churchId`. Other-tenant reads return `404`.

---

## 8. Phase-by-phase implementation steps

Legend: **[BE]** backend · **[FE]** frontend · **[DB]** migration · **[T]** tests · **[D]** docs.

---

### Phase A — Unified Post model ✅ shipped

**Delivered**
- `src/modules/member-home/feed-types.ts` — `MemberFeedItem` / `UnifiedPost` with author, media, audience, surfaces, engagementPolicy, engagement.
- `src/modules/member-home/post-mappers.ts` — `mapPastoralToUnifiedPost`, `mapAnnouncementToUnifiedPost`.
- `src/modules/member-home/feed.ts` — batch enrichment (media, audiences, reaction/comment totals, `myReaction`).
- `src/app/(member)/_shared/api-types.ts` — client type.
- `src/app/(member)/home/home-client.tsx` — FeedCard with cover, badges, counts, deep links.
- i18n Home keys (en/sw); tests `unified-post-mapper.test.ts`, `feed-cursor.test.ts`; `docs/MEMBER_FEED_POST_MODEL.md`.

**Carry-forward**: `shareEnabled` is always `false` until Phase C; `member_post` source reserved until Phase E.

---

### Phase B1 — Media foundation (size: L) ✅ shipped

**Goal**: fast, private, reliable media. Fix iPhone video playback.

**Prerequisites**: network permission to install `sharp`.

#### Step 1 — Range streaming [BE]
1. `src/modules/media/local-store.ts`: add `openMediaReadStream(path, { start, end })` and `statMedia(path)` (size) without reading the whole file.
2. `src/modules/media/service.ts`: add `getMediaStream(ctx, id, range?)` returning `{ stream, contentType, totalSize, start, end }`; keep tenant/visibility checks of `getMediaContent`.
3. New pure helper `src/modules/media/range.ts`: `parseRangeHeader(header, size)` → `{ start, end } | 'unsatisfiable' | null` (single range only; multi-range → full response).
4. `src/app/api/v1/media/[id]/content/route.ts`:
   - Always send `Accept-Ranges: bytes`.
   - With valid `Range` → **206** + `Content-Range: bytes start-end/total` + `Content-Length`.
   - Invalid → **416** + `Content-Range: bytes */total`.
   - No `Range` → 200 streamed.
   - Keep `Cache-Control: private, max-age=3600`, request-id header.
5. Support `?size=thumb|card|full` for images (Step 3); unknown size → original.

#### Step 2 — Migration `0050_media_pipeline.sql` [DB]
1. `pastoral_content_media` add:
   - `alt_text text`
   - `aspect text` CHECK in (`16:9`,`4:5`,`1:1`)
   - `focal_x numeric(4,3)`, `focal_y numeric(4,3)` CHECK 0..1
   - `poster_media_asset_id uuid` → `media_assets(id)`
   - `external_provider text` CHECK in (`youtube`)
   - `external_url text`, `external_id text`
   - make `media_asset_id` nullable; CHECK: `media_asset_id IS NOT NULL OR (external_provider IS NOT NULL AND external_id IS NOT NULL)`
2. New `media_upload_sessions`: `id, church_id, created_by, file_name, declared_content_type, total_bytes, chunk_bytes, chunks_total, chunks_received int[] or bitmap, status ('open'|'completed'|'expired'|'failed'), media_asset_id null, expires_at, created_at, updated_at` + RLS.
3. Update Drizzle schemas: `src/modules/pastoral/db-schema.ts`, `src/modules/media/db-schema` (or where `media_assets` lives).

#### Step 3 — Image pipeline [BE]
1. `pnpm add sharp` (needs network).
2. New `src/modules/media/image-pipeline.ts`:
   - `sharp(input, { limitInputPixels: 40_000_000 }).rotate()` (auto-orient).
   - Re-encode original **without metadata** (EXIF/GPS/XMP removed) → store as sanitized original.
   - Variants: `thumb` 320w, `card` 720w, `full` 1440w — WebP quality ~78; never upscale.
   - Blur placeholder: 16px-wide WebP → base64 data URL (~200 bytes).
   - Return `{ widthPx, heightPx, variants: { thumb, card, full }, blurDataUrl }`.
3. Store variant files beside the original in the local store (`<assetId>/<variant>.webp`); save `variants` + `blurDataUrl` in `media_assets.metadata`; set width/height.
4. Call the pipeline from `uploadPastoralMediaFile` (`src/modules/pastoral/media-library.ts`) and the generic image upload in `src/modules/media/service.ts` (event posters, church logo).
5. GIF: keep animated original; generate static variants from first frame.
6. Failures: keep original, mark `processing_status = 'failed'`, log; feed falls back to original URL.

#### Step 4 — Resumable uploads [BE]
1. `POST /api/v1/pastoral/media/upload-sessions` body `{ fileName, contentType, totalBytes }` → `{ sessionId, chunkBytes: 5_242_880, chunksTotal, expiresAt }`. Require `pastoral_media:manage`; validate size against `PASTORAL_MAX_BYTES`.
2. `PUT /api/v1/pastoral/media/upload-sessions/:id/chunks/:index` raw body; idempotent per index; validate chunk length.
3. `GET /api/v1/pastoral/media/upload-sessions/:id` → received indexes (for resume).
4. `POST /api/v1/pastoral/media/upload-sessions/:id/complete` → assemble, run `detectPastoralFile`, dedupe by SHA-256, store, run image pipeline if image → returns library item.
5. Expiry: 24h; sweep expired sessions and temp chunks on each new session creation.
6. Files ≤ 8 MB keep the single-request upload.

#### Step 5 — YouTube links [BE]
1. `src/modules/pastoral/external-video.ts`: `parseYouTubeUrl(url)` accepts `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/live/`, `youtube.com/shorts/`, `m.youtube.com`; returns `{ id }` or null. Rejects other hosts.
2. Content create/patch media schema (`src/modules/pastoral/schemas.ts`) accepts `{ role: 'video', external: { url } }`; server parses and stores provider/id/url.
3. Thumbnail URL derived: `https://i.ytimg.com/vi/<id>/hqdefault.jpg`.
4. If a CSP is introduced in `next.config.ts`, allow `frame-src https://www.youtube-nocookie.com` and `img-src https://i.ytimg.com`.

#### Step 6 — Video poster and duration [FE + BE]
1. Client: on video file select, load into `<video>`, read `duration`, seek to ~1s, draw to canvas → WebP poster blob.
2. Upload poster as image (through pipeline) → `posterMediaAssetId`; send `durationSeconds` with the video.
3. Server validates duration (> 0, ≤ 4h) and stores on `media_assets.duration_seconds`.
4. Remove manual "duration seconds" field from the editor when a video is attached.

#### Step 7 — Shared upload helper [FE]
1. `src/app/(admin)/_lib/media-upload.ts`:
   - `prepareImage(file)` → canvas resize to max 2048px long edge, JPEG/WebP 0.82; skip if already small.
   - `prepareVideo(file)` → `{ durationSeconds, posterBlob }`.
   - `uploadFile(file, { onProgress, signal })` → single request ≤ 8 MB else resumable session with retry/backoff per chunk and resume from `GET session`.
2. Use it in the studio Upload tab (`pastoral-studio-client.tsx`).

#### Step 8 — DTO and member rendering [BE + FE]
1. `post-mappers.ts` + feed enrichment: add `variants`, `blurDataUrl`, `altText`, `aspect`, `focal`, `posterUrl`, `durationSeconds`, `external` to `media[]`. Batch-load asset metadata (single query).
2. Member content GET (`member-read` / reader API) returns the same media fields.
3. `(member)/_shared/api-types.ts` mirror types.
4. Home card: `<img srcset>` thumb/card/full, `sizes`, `loading="lazy"`, `decoding="async"`, blur background, `object-position` from focal point, fixed aspect.
5. Reader: `<video poster preload="metadata" playsInline controls>` (no autoplay); YouTube "lite" facade (thumbnail + play button → inject `youtube-nocookie` iframe on tap); audio unchanged but now seekable.

#### Step 9 — Backfill [BE]
1. `scripts/backfill-media-variants.mjs`: iterate image assets without `metadata.variants`, run pipeline, batch of 20, resumable, dry-run flag.

#### Step 10 — Tests [T]
- `range.test.ts`: valid, open-ended (`bytes=100-`), suffix (`bytes=-500`), out of bounds → 416, malformed → null.
- `image-pipeline.test.ts`: fixture JPEG **with GPS** → output has no EXIF/GPS; variants never upscale; blur URL < 1 KB.
- `external-video.test.ts`: accepted and rejected URLs.
- `upload-sessions.test.ts`: chunk idempotency, completion order, expiry.
- Mapper test: new media fields present; fallbacks when variants missing.
- New smoke `scripts/smoke-pastoral-media.mjs`: upload image → variants exist; range request → 206.

#### Step 11 — i18n and docs [D]
- Keys: upload progress/resume/failed, poster, duration, YouTube link field + invalid message, alt text label/hint.
- Update `PASTORAL_CONTENT_FOUNDATION.md` (Phase B1 section), `MEMBER_FEED_POST_MODEL.md` (media fields).

#### B1 acceptance
- [x] Video plays and seeks on iPhone Safari; audio seeks. *(Range 206; device UAT pending sign-off)*
- [x] Feed images served as ~720px WebP with blur placeholder.
- [x] Stored photos contain no GPS/EXIF.
- [x] Interrupted 100 MB upload resumes from last chunk. *(session API + client helper; large-file UAT pending sign-off)*
- [x] YouTube link shows thumbnail; plays after one tap via `youtube-nocookie`.
- [x] Existing images backfilled. *(script shipped: `scripts/backfill-media-variants.mjs`)*
- [x] All Section 7 gates. *(typecheck / i18n / test / smoke pass; full-repo lint still blocked by pre-existing React Compiler debt — B1 modules lint clean; see UAT checklist)*

---

### Phase D — Feed engagement (size: M) ✅ shipped

**Goal**: Amen, react, comment and save from Home cards.

#### Step 1 — Visibility helper [BE]
1. `src/modules/pastoral/repository.ts`: `isPastoralVisibleToMember(db, ctx, personId, contentId)` — single query: content published, not deleted, and audience `all_members` OR person is an active member of an audience unit.
2. Replace `assertPublishedVisible` (engagement.ts) and `assertContentVisible` (member-library.ts) to use it.

#### Step 2 — Summary reaction response [BE]
1. `setReaction` / `clearReaction` accept `{ view: 'summary' | 'full' }`.
2. Route `contents/[id]/reactions/route.ts` reads `?view=summary` → returns `{ reactionTotal, myReaction }`.

#### Step 3 — Saved flag [BE]
1. Feed enrichment batch-loads `member_spiritual_bookmarks` for the page's content IDs → `engagement.saved`.
2. Add `saved` and `showCounts` (true for official) to DTO types (server + client).

#### Step 4 — Post card component [FE]
1. `src/app/(member)/_shared/post-card/post-card.tsx` (+ `PostCardView`): Instagram order —
   - Header: author mark/logo, bold name · relative time, badge, "Edited", ⋯ menu.
   - Media full-bleed (default **4:5**), carousel dots + "1/n".
   - Action row: Amen · Comment · Share (left) · Save (right).
   - Soft counts line when totals > 0 and `showCounts` (official only).
   - Caption: bold author + title/body clamp + "more" → `href`.
   - "View all N comments" → comment sheet.
2. Announcements keep the notice card (no action row).
3. Replace `FeedCard` in `home-client.tsx`.

#### Step 5 — Reaction button [FE]
1. Pure function `nextReactionState(current, action)` in `post-card/reaction-state.ts`:
   - `tap`: null → `amen`; any → null.
   - `pick(code)`: code === current → null; else code.
2. Interaction: pointer down timer 450 ms → open tray; release before → tap. Right-click opens tray. Keyboard: Enter/Space = tap; ArrowUp or menu item "More reactions" opens tray; tray is a `role="menu"` with 4 `menuitemradio`; Esc closes, focus returns.
3. Optimistic update + rollback + toast on error; call `PUT/DELETE …/reactions?view=summary`.
4. One-time hint "Hold for more responses" (localStorage flag).
5. Motion: scale 0.9 → 1.1 → 1.0 (~180 ms); disabled under reduced motion.
6. Icon: add `praying-hands` (Amen) and reaction icons to `src/app/_ekklesia/icons/icon-paths.tsx`; gold active state using brand tokens.

#### Step 6 — Comment sheet [FE]
1. Extract comment list/composer/report UI from `pastoral-content-reader.tsx` into `(member)/_shared/comments/` (shared by reader and sheet).
2. `CommentSheet` uses `Dialog` (`sheetOnMobile`), loads `GET …/comments` on open, posts via existing APIs, "Open full post" link.
3. Hide Comment button when `commentsEnabled` false; hide reply when `repliesEnabled` false.

#### Step 7 — Save [FE]
1. Toggle `POST/DELETE …/bookmark` optimistically; toast "Saved to your library" with link to `/spiritual-growth?category=library`.

#### Step 8 — i18n [D]
- Keys: `amen`, `moreReactions`, `reactionHint`, reaction labels (reuse existing), `saved`, `savedToLibrary`, `viewAllComments`, `commentsTitle`, `openFullPost`, `responsesCount`, errors.

#### Step 9 — Tests [T]
- `reaction-state.test.ts` (all transitions).
- Visibility helper: audience unit member/non-member; post older than 200 newest still visible.
- Feed `saved` flag mapping; summary response shape.
- Smoke: react from feed → reload → state persists.

#### D acceptance
- [x] Amen, change reaction, comment, reply, save from Home without navigation. *(PostCard + CommentSheet; device UAT pending)*
- [x] State persists after reload. *(summary PUT/DELETE + bookmark APIs; reload UAT pending)*
- [x] Disabled features hidden per post; announcements unchanged.
- [x] Keyboard + screen reader complete; reduced motion respected. *(tray menu + hint; full a11y UAT pending)*
- [x] Section 7 gates. *(typecheck / i18n / focused tests / smoke pass; full-repo lint still pre-existing debt; browser UAT pending)*

---

### Phase B2 — Composer (size: L)

**Goal**: full-page, media-first composer with "Where & who", languages, links, drafts and safe publishing.

#### Step 1 — Migration `0051_pastoral_composer.sql` [DB]
1. `pastoral_contents` add: `authoring_unit_id uuid` → `organisational_units`, `event_id uuid` → `events`, `venue_id uuid` → `church_venues`, `edited_at timestamptz`, `share_enabled boolean not null default true`, `primary_language text not null default 'en'`.
2. `pastoral_content_translations`: `id, church_id, content_id, language ('sw'), title, summary, body, verse_text, prayer_points jsonb, reflection_questions jsonb, created/updated by/at, deleted_at`; unique `(content_id, language)`; RLS.
3. `pastoral_content_ministry_tags`: `id, church_id, content_id, organisational_unit_id`; unique pair; RLS.
4. `church_venues`: `id, church_id, name, address_line, notes, is_active, created/updated by/at, deleted_at`; unique `(church_id, lower(name))`; RLS.
5. Seed script: create venues from distinct non-empty `events.location` per church (idempotent).
6. Versions snapshot (`pastoral_content_versions`) must include translations, tags, links.

#### Step 2 — Backend contracts [BE]
1. `schemas.ts` create/patch add: `authoringUnitId`, `eventId`, `venueId`, `ministryTagIds[]`, `translations: { sw?: {...} }`, `shareEnabled`, media items with `altText`, `aspect`, `focal`, `posterMediaAssetId`, `external`.
2. Policy: `assertCanPostAs(ctx, unitId)` — staff with church-wide publish may post as any unit; ministry leaders only for units they lead (reuse organisation leadership lookups). Church (null) requires church-wide write.
3. Validate `eventId` belongs to church; `venueId` active; tags are ministry units.
4. `GET /api/v1/pastoral/contents/:id/reach` → `{ estimatedMembers }` (count distinct active members across audiences; aggregate only).
5. `POST /api/v1/pastoral/contents/:id/preflight` → `{ warnings: [{ code, field, message }] }` codes: `no_cover`, `title_truncated`, `summary_truncated`, `image_too_small` (< 720w), `aspect_mismatch`, `missing_alt_text`, `video_without_poster`, `missing_translation` (when church has sw enabled), `empty_body`.
6. Venues API: `GET/POST/PATCH /api/v1/church/venues` (church settings permission).
7. Member read and feed: pick translation for viewer locale with fallback to primary; expose `author` (church/ministry + logo), `links.event`, `links.venue`, `links.ministryTags`.
8. Publish/submit/schedule unchanged; confirmation data comes from reach + surfaces.

#### Step 3 — Composer route and layout [FE]
1. Route `src/app/(admin)/admin/pastoral/compose/[id]/page.tsx` (`new` creates draft on first meaningful change).
2. Layout: left step list (status per step: complete/warning), centre form, right phone preview (B3; placeholder card until then), sticky bottom action bar.
3. Steps:
   1. **Start** — template gallery (B5; until then: type picker + "From upload").
   2. **Media** — dropzone (multi), library picker, reorder (drag + keyboard up/down), per-item: crop aspect (applies to carousel from first item), focal point drag, rotate, brightness/contrast/warmth (canvas, applied before upload), alt text, poster (video), YouTube URL field; max 10 images.
   3. **Words** — type-specific fields (port from editor dialog), character counters with card truncation markers, tabs **English | Swahili** ("Add Swahili version").
   4. **Where & who** — Post as (select), Surfaces chips with one-line descriptions (Home · Spiritual Growth · Notification), Audience (All members / Selected ministries multi-select) + live reach, Event picker, Venue picker, Ministry tags.
   5. **Interactions** — Reactions, Comments, Replies, Share toggles with explanations.
   6. **Review** — preflight warnings (each links to its step), final actions.
4. Action bar: Save draft (autosave status "Saved · 2s ago"), Schedule (date/time, church timezone), primary **Publish** or **Submit for approval** by permission.
5. Publish confirmation dialog: surfaces + estimated members + notification yes/no.
6. Drafts: autosave debounce 1.5s; offline queue in `localStorage` keyed by content id → sync on reconnect; `beforeunload` + in-app navigation guard "Leave without saving?"; blank untouched drafts not created.
7. Studio: "Create" and "Edit" open the composer; delete `content-editor-dialog.tsx` after parity.

#### Step 4 — i18n [D]
- All step titles, helper text, chips, warnings (one key per preflight code), confirmation copy, venue management strings.

#### Step 5 — Tests [T]
- `assertCanPostAs` matrix.
- Translation resolution (sw viewer with/without translation).
- Preflight rules (one test per code).
- Reach returns number only.
- Venue validation; event cross-church rejection.
- Smoke `scripts/smoke-pastoral-composer.mjs`: create with media + sw + post as ministry → submit → approve → visible in feed in sw.

#### B2 acceptance
- [x] Sermon post with 3 images + YouTube link, English + Swahili, posted as Youth Ministry, linked event + venue, published through approval. *(composer + APIs + smoke translation/venue path; device UAT pending)*
- [x] Member sees ministry header, venue, "View event", own language. *(feed/detail locale + links shipped; device UAT pending)*
- [x] Autosave, offline recovery and leave guard work. *(debounce + localStorage + beforeunload)*
- [x] Section 7 gates. *(typecheck / i18n / test / migrate / venues seed / composer smoke; browser UAT pending; full-repo lint still pre-existing debt)*

---

### Phase B3 — Real preview (size: M)

#### Step 1 — Shared member components [FE]
1. Ensure `PostCard`, reader body, Spiritual Growth tile and notification row are pure presentational components importable by admin (no member-only hooks inside; data via props).

#### Step 2 — Composer preview pane [FE]
1. Phone frame (390×844 scaled) rendering the real components with draft data mapped to the Post DTO (reuse mapper logic client-side or `GET …/contents/:id/preview-dto`).
2. Tabs: Home card · Reader · Spiritual Growth tile · Notification.
3. Toggles: English/Swahili, phone/tablet.
4. Engagement controls rendered disabled.

#### Step 3 — Preview links [DB + BE + FE]
1. Migration `0052_pastoral_preview_tokens.sql`: `id, church_id, content_id, token_hash, expires_at, created_by, revoked_at, created_at`; RLS.
2. `POST /api/v1/pastoral/contents/:id/preview-links` → `{ url, expiresAt }` (random 32-byte token, store SHA-256).
3. `DELETE …/preview-links/:linkId` revoke.
4. Page `/preview/[token]`: validates hash + expiry + not revoked; renders reader read-only; `noindex`; requires signed-in staff of the same church (preview is for staff devices).
5. Audit create/revoke.

#### Step 4 — Tests [T]
- Token expiry, revoke, wrong church, hash compare.
- Preview DTO equals feed DTO for the same draft (snapshot).

#### B3 acceptance
- [x] Preview matches the live member rendering pixel-for-pixel in both languages. *(live + preview both mount `ReaderBodyView`; interactive slots only on live; browser side-by-side UAT still required for visual sign-off)*
- [x] "Preview on my phone" link works for 24h, then fails; revoke works. *(hashed tokens + staff same-church resolve; wrong-church/revoke/expiry unit tests + smoke; signed-out/other-church device smoke still pending)*

---

### Phase B4 — Posts list, Planner, live edit (size: M)

#### Step 1 — List API [BE]
1. `GET /api/v1/pastoral/contents` filters: `status[]`, `from`, `to`, `authoringUnitId`, `contentType`, `q`, cursor pagination; includes cover thumb, audience summary, surfaces, scheduled/published dates.

#### Step 2 — Live edit [BE]
1. `PATCH /api/v1/pastoral/contents/:id/live` (`pastoral_content:publish`; content `published` or `scheduled`).
2. Allowed fields: title, summary, body, type-specific text fields, translations, cover, media alt/aspect/focal/poster, event, venue, ministry tags, interaction toggles.
3. Disallowed → 409 `requires_approval`: audience widened (new unit or switch to all_members), content type change, author change, surfaces add Notification.
4. Writes version snapshot, audit `pastoral_content.live_edited`, sets `edited_at`; no notice/notification.
5. "Request change" flow for disallowed edits: unpublish → apply → submit for approval (existing endpoints), guided by UI.

#### Step 3 — Version diff [BE + FE]
1. `GET /api/v1/pastoral/contents/:id/versions/:a/diff/:b` → per-field `{ field, before, after }`.
2. Composer Versions panel: side-by-side diff → Restore.

#### Step 4 — Posts tab and Planner [FE]
1. Studio "Posts" tab: status tabs (Drafts · Pending · Scheduled · Published · Archived), filters, rows (cover, title, type, author, audience, date, status pill), row actions (Edit, Preview, Duplicate, Schedule, Unpublish).
2. Planner: week/month calendar of scheduled + published; drag to reschedule (`pastoral_content:schedule`) with confirm; keyboard alternative (Reschedule dialog).

#### Step 5 — Member "Edited" label [FE]
1. Post card and reader show "Edited" next to time when `editedAt` set; tooltip with date.

#### Step 6 — Tests [T]
- Allowed vs disallowed live fields; widening detection; audit + version written; diff output; planner reschedule permission.

#### B4 acceptance
- [x] Publisher fixes a typo live; members see "Edited"; no new notification. *(live edit + editedAt on card/reader; no notice on live edit; device UAT pending)*
- [x] Widening audience is blocked with a clear path to approval. *(409 requires_approval + Request change → unpublish → draft edit → submit)*
- [x] Planner shows the week; drag reschedule works with permission only. *(week/month + drag + keyboard Reschedule; schedule/publish perm gated)*

---

### Phase B5 — Templates (size: M)

#### Step 1 — Built-ins [BE]
1. `src/modules/pastoral/templates.ts`: array of built-ins `{ id, contentType, nameKey, descriptionKey, defaults: { surfaces, interactions, aspect, fields }, fieldPrompts }`:
   - Sunday sermon recap (sermon; 16:9; speaker/date prompts; comments on)
   - Daily verse (bible_verse; 1:1; verse card suggested)
   - Weekly devotional (devotional; 4:5)
   - Call to prayer (prayer_resource; prayer points)
   - Bible study guide (bible_study; reflection questions)
   - Ministry update (ministry_publication; post as ministry)
   - Event recap (pastoral_message; event link prompt; carousel)

#### Step 2 — Church templates [DB + BE]
1. Migration `0053_pastoral_templates.sql`: `id, church_id, name, content_type, payload jsonb, created/updated by/at, archived_at`; unique `(church_id, lower(name)) where archived_at is null`; RLS.
2. Payload validated by a template schema derived from create schema **minus** audience, event, venue, schedule, translations' content optional.
3. API: `GET/POST /api/v1/pastoral/templates`, `PATCH/DELETE /api/v1/pastoral/templates/:id` (`pastoral_content:write`; archive requires `:publish`). Audit create/archive.
4. "Save as template" from composer → strips audience-specific data.

#### Step 3 — Verse card designer [FE]
1. `src/app/(admin)/admin/pastoral/verse-card/verse-card-designer.tsx`:
   - Inputs: verse text, reference, translation, background (ivory, forest, gold solids; worship photos from `public/brand/imagery`), size 1:1 (1080²) or 4:5 (1080×1350), text alignment.
   - Render with canvas using brand fonts (await `document.fonts.ready`), auto-fit text, safe margins, small church mark.
   - Export WebP → upload via B1 helper → set as cover; alt text auto = verse + reference.
2. Available from the Daily verse template and the Media step.

#### Step 4 — Composer integration [FE]
1. Start step gallery: Built-in | Our templates; preview thumbnails; apply → prefill + jump to Media.
2. Studio "Templates" tab: list, rename, archive.

#### Step 5 — Tests [T]
- Template schema validation; apply mapping; save-as-template strips audience; designer output dimensions.

#### B5 acceptance
- [x] Each built-in creates a correctly prefilled draft. *(apply API + Start gallery; device UAT pending)*
- [x] A church template saved from a post reappears in the gallery. *(save-as strips audience; Studio Templates tab)*
- [x] Verse card produces a crisp branded image with alt text. *(canvas WebP export → upload → cover + alt; device screenshot pending)*

---

### Phase C — Share sheet (size: S)

#### Step 1 — Migration `0054_post_sharing.sql` [DB]
1. `pastoral_share_events`: `id, church_id, content_id, channel ('copy_link'|'whatsapp'|'native'), created_at`; **no person column**; RLS.

#### Step 2 — Links and privacy [BE]
1. Route `/p/[contentId]`: signed-out → sign-in then redirect; signed-in non-member or not in audience → "This post isn't available"; else redirect to reader.
2. Open Graph for `/p/*`: church name + "Shared from {church} on Ekklesia" + church logo; **never** title/body/media.
3. `POST /api/v1/member/pastoral/contents/:id/share-events` `{ channel }` (visibility checked; rate-limited).
4. Respect `share_enabled`; DTO `engagementPolicy.shareEnabled` now real.
5. Analytics: add share totals by channel (aggregate).

#### Step 3 — Share sheet UI [FE]
1. Share button in the action row slot and reader.
2. Sheet (Dialog): Copy link (clipboard + toast), WhatsApp (`https://wa.me/?text=<title> <url>` — title only if church allows; default URL + church name), More… (`navigator.share` when available).
3. Record share event after the action.

#### Step 4 — Tests [T]
- Link guard (signed-out, other church, outside audience); OG tags contain no content; share event has no person.

#### C acceptance
- [x] Copy/WhatsApp/native share work on mobile. *(Share sheet + share-events; device UAT pending)*
- [x] Non-members learn nothing from the link or preview card. *(OG = church name/logo only; `/p` gate)*
- [x] Staff can disable sharing per post. *(share_enabled / engagementPolicy.shareEnabled)*

---

### Phase E — Member posts (size: L) ✅ shipped

#### Step 1 — Settings and permission [BE]
1. `src/modules/churches/settings-schema.ts`: add `memberPosts: { enabled (default false), audience: 'my_ministries'|'church', dailyLimit (default 3), holdLinks (default true), keywords: string[] }`.
2. Permission `member_posts:moderate` in `permission-catalogue.ts`; seed to senior pastor, pastoral leadership, church administrator; SoD template tests.

#### Step 2 — Migration `0056_member_posts.sql` [DB]
1. `member_posts`: `id, church_id, person_id, body, audience_type, organisational_unit_id, status ('pending'|'published'|'declined'|'removed'), decline_reason, hold_reason, published_at, edited_at, created/updated by/at, deleted_at`.
2. `member_post_media` (images only, max 4, alt text), `member_post_reactions`, `member_post_comments` (one reply level), `member_post_reports`. All RLS.

#### Step 3 — Safeguarding [BE]
1. Eligibility: setting enabled; active member; `people.date_of_birth` present and age ≥ 18 — if DOB missing → blocked with "Ask the church office to confirm your details".
2. No tagging people, no links when `holdLinks` (held for review), keywords → held.
3. Daily limit per person.

#### Step 4 — APIs [BE]
- Member: create, list mine, edit/resubmit (declined only), delete own, react, comment, report.
- Moderation (`member_posts:moderate`): pending queue, approve, decline with reason (author notified in-app), remove published, reports queue.
- Feed: new `member_post` source mapper; `author.kind = 'person'`; badge "Member post"; `engagement.showCounts = false`.

#### Step 5 — UI [FE]
- Member composer (simplified B2): text, up to 4 photos (B1 helper + light edit), audience per setting, preview, Submit; "My posts" with status + decline reason + Edit & resubmit.
- Studio "Moderation" tab: Pending (approve/decline with canned reasons), Reports, Settings (enable, audience, limits, keywords).
- Review SLA hint in UI (oldest pending age).

#### Step 6 — Tests [T]
- Off-by-default enforced; age gate (under 18, missing DOB); hold rules; decline → resubmit; counts hidden; RBAC isolation smoke.

#### E acceptance
- [x] Disabled church: no composer, API 403. *(eligibility + settings default off; device UAT pending)*
- [x] Enabled: adult member posts → pending → approved → visible with "Member post" badge and no counts. *(code path shipped; device UAT pending)*
- [x] Minor and missing-DOB accounts cannot post. *(unit + smoke)*
- [x] Declined post shows reason; resubmit works. *(API + My posts UI)*

---

### Phase F — Highlights rail (size: M, optional)

#### Step 1 — Migration `0057_highlights.sql` [DB]
1. `pastoral_highlights`: `id, church_id, authoring_unit_id, media_asset_id, caption, audience (reuse audience table or jsonb), expires_at, archived_at, created/updated by/at`.
2. `pastoral_highlight_views`: `id, church_id, highlight_id, person_id, viewed_at`; unique pair; RLS. Private.

#### Step 2 — Backend [BE]
- Create from composer ("Also add to Highlights", image or ≤60s video); expire 24h; staff archive.
- `GET /api/v1/member/highlights` → tray (authors with unseen flag + count), ordered unseen first.
- `GET …/highlights/:authorKey` items; `POST …/highlights/views` batch (idempotent set).

#### Step 3 — UI [FE]
- Home rail: author rings (gold unseen, grey seen), accessible names ("Youth Ministry, new highlights").
- Viewer: full screen, segmented progress (image 5s, video length), tap right ⅔ / left ⅓, hold pause, swipe down close, keyboard (←/→/Space/Esc), pause when hidden; seen marked when displayed; batched `sendBeacon` on close.

#### Step 4 — Tests [T]
- Navigation pure function (all edge cases), expiry filter, view privacy (no staff API).

#### F acceptance
- [ ] Highlights appear for 24h then disappear; rings update; viewer fully accessible.

---

## 9. Meta benchmark checklist (master)

Mark each item per phase as **Match**, **Intentional difference** (with reason) or **Gap**.

| # | Meta pattern | Phase | Target |
|---|---|---|---|
| 1 | Viewport-sized WebP images | B1 | Match — **done** |
| 2 | Tiny blurred preview | B1 | Match — **done** |
| 3 | Strip location metadata | B1 | Match — **done** |
| 4 | Alt text in composer | B1/B2 | Match (warning) — **done** (composer alt + preflight) |
| 5 | Carousel shares first aspect; reorder | B1/B2 | Match (max 10 vs 20 — intentional) — **done** (keyboard reorder; aspect warning) |
| 6 | Byte-range streaming | B1 | Match — **done** |
| 7 | Adaptive bitrate video | — | Gap (deferred: object storage) |
| 8 | Resumable uploads | B1 | Match — **done** |
| 9 | Autoplay muted video | — | Intentional difference (data cost) |
| 10 | Poster + duration auto | B1 | Match — **done** |
| 11 | Consistent post anatomy | D + Meta feed | Match — **done** (PostCard IG order: header→media→actions→count→caption→view-all) |
| 12 | Tap = default reaction, long-press = set | D | Match — **done** |
| 13 | Double-tap react | — | Intentional difference |
| 14 | Optimistic feedback + micro-motion | D | Match — **done** |
| 15 | One-level comment threads | D | Match — **done** (CommentSheet) |
| 16 | Quiet hide / turn off comments | existing + B2 | Match — **done** (interactions step toggles) |
| 17 | Pin comments | — | Gap (candidate later) |
| 18 | Save to private collection | D | Match — **done** (bookmark / library) |
| 19 | Like counts optional | D/E | Adapted — **soft count line under actions on official**; never on member posts |
| 20 | Composer stages; skippable edit | B2 + Quick Post | Match — **done** (Quick Post Pick→Edit→Caption; Edit skippable) |
| 21 | Audience visible while composing | B2 + Quick Post | Match — **done** (audience chip on Quick Post) |
| 22 | Safe defaults / over-share confirmation | B2 | Match — **done** (confirm dialog + reach) |
| 23 | Per-destination text | B2 | Adapted (per language) — **done** (EN/SW) |
| 24 | Live preview beside editor | B3 | Match — **provisional** (phone frame + shared `ReaderBodyView` / surfaces; browser side-by-side UAT pending) |
| 25 | Server drafts | B2 | Match — **done** |
| 26 | Leave → save/discard | B2 + Quick Post | Match — **done** (Quick Post Discard / Save as draft sheet; members Discard only) |
| 27 | Publish / Schedule / Finish later | B2 + Quick Post | Match — **publish/submit + save draft done; schedule still via studio** |
| 28 | Planner calendar | B4 | Match — **done** (week/month + drag/keyboard; device UAT pending) |
| 29 | Edit after publish | B4 | Match — **done** ("Edited" + live edit + re-approval rules) |
| 30 | Active times suggestion | — | Gap (needs analytics) |
| 31 | Text background posts | B5 | Adapted — **done** (verse card designer; device screenshot pending) |
| 32 | Least-privilege task roles | all | Match (existing RBAC) |
| 33 | Share sheet: copy/WhatsApp/OS | C | Match — **done** (device UAT pending) |
| 34 | Repost with credit | — | Intentional difference (not in first cut) |
| 35 | Links respect audience | C | Match — **done** (`/p` visibility + OG no content) |
| 36 | Post approval queue + feedback | E | Match — **done** (studio pending + decline notices; device UAT pending) |
| 37 | Auto rules (links/keywords) | E | Match — **done** (`holdLinks` + keywords → hold_reason) |
| 38 | Stories tray + viewer | F | Adapted (church highlights) |
| 39 | Seen = actually displayed | F | Match |
| 40 | Ranked feed / recommendations / ads | — | Intentional difference |
| 41 | Collab posts | — | Deferred |
| 42 | AI composer help | — | Deferred (Meta also minimal) |

---

## 10. QA and UAT scripts

Run on a phone-sized browser (390×844) and desktop, in English and Swahili, with synthetic seed data.

**B1**
1. Upload a 12 MP JPEG with GPS → library shows image; download original → no GPS.
2. Upload a 120 MB MP4; disable network mid-way; re-enable → completes.
3. Open the post on iPhone Safari → video plays; seek to 50%.
4. Paste a YouTube live URL → thumbnail; tap → plays (nocookie).

**D**
1. Tap Amen → gold + count +1; reload → persists.
2. Long-press → choose Thankful → icon changes; tap again → cleared.
3. Keyboard: Tab to Amen, Enter, ArrowUp → tray, choose, Esc.
4. Open comments sheet → post comment → reply → delete own.
5. Save → toast → appears in My Library.

**B2/B3**
1. New sermon from template → 3 images (crop 4:5, focal, alt text) → English + Swahili → Post as Youth Ministry → event + venue → Review warnings → Submit.
2. Approver approves → member (sw) sees Swahili version, ministry header, venue, "View event".
3. Kill network while typing → reconnect → draft intact.
4. Preview on phone link → opens; after revoke → fails.

**B4**
1. Fix typo live → "Edited" shows; no notification.
2. Try adding all members audience on a ministry post → blocked with approval path.
3. Planner drag to next Sunday → scheduled time updated.

**B5**
1. Daily verse template → verse card → cover set with alt text → publish.
2. Save as template → reuse.

**C**
1. Share → WhatsApp → link opens for a member; signed-out → sign-in; other church → unavailable; WhatsApp preview shows only church name.

**E**
1. Enable member posts → adult posts → pending → approve → "Member post", no counts.
2. Member with DOB under 18 → cannot post. Missing DOB → blocked message.
3. Post with a link → held; decline with reason → edit & resubmit.

**F**
1. Add highlight → ring gold → view → grey; after 24h gone.

Record results in `docs/UAT_CHECKLIST.md` (new section per phase).

---

## 11. Rollout, operations and rollback

**Order of migrations**: 0050 → 0051 → 0052 → 0053 → 0054 → 0055 → 0056 (each only when its phase ships).

**Per phase rollout**
1. Rehearse migrations (`pnpm db:rehearse`).
2. Apply to local/dev; run backfills (B1 variants; B2 venues).
3. Seed synthetic examples (`scripts/seed-dev.sql`): posts with images, a YouTube sermon, sw translations, a venue, a template, member posts (E, when enabled).
4. Smoke scripts green.
5. UAT on pilot church (CrossLife) staging data (synthetic).
6. Enable feature (E and F behind church settings; others on by default).

**Feature flags**
- `memberPosts.enabled` (church settings, default off).
- Highlights: module toggle under `pastoral` settings (default off until F ships).

**Monitoring**
- Log image pipeline failures, upload session failures/expiries, 416 rates, preview link usage, moderation queue age.
- Track Home payload size and image bytes per card (dev tools + periodic check).

**Rollback**
- Code: revert the phase; migrations are additive (new columns nullable / defaults), so older code keeps working.
- Media variants: feed falls back to original URL if variants missing.
- Member posts/highlights: disable via settings without data loss.

**Storage**
- Local `.data/media` is pilot-only. Before scaling video: object storage + signed uploads + CDN, then consider HLS/DASH transcoding.

---

## 12. Deferred items and future work

- Adaptive bitrate video (HLS/DASH) after object storage.
- Co-authored posts (ministry + pastor) with acceptance.
- Named save collections.
- Pin comments (up to 3) by staff.
- "My ministries" feed filter (uses ministry tags from B2).
- Active-times suggestion from read analytics.
- AI assistance (alt text suggestion, sermon summary) — always staff-reviewed.
- Official in-app repost with attribution.
- External social cross-posting (Facebook/Instagram APIs).

---

## 13. Glossary

- **Post** — any feed item (official pastoral content, announcement, member post) in the unified DTO.
- **Surface** — where a post appears: Home, Spiritual Growth, Notifications.
- **Audience** — who may see a post: all members or selected ministries.
- **Variant** — resized image version (thumb/card/full).
- **Blur placeholder** — tiny image shown while the real one loads.
- **Preflight** — pre-publish warnings in the Review step.
- **Live edit** — editing a published post without unpublishing.
- **Highlights** — 24h church/ministry media rail.
- **Ministry** — an `organisational_units` row.

---

## 14. Sources

- Instagram Help: [Post a photo](https://help.instagram.com/442418472487929), [Carousel](https://help.instagram.com/269314186824048), [Effects](https://help.instagram.com/1424679781131460), [Drafts](https://help.instagram.com/1066736386712867), [Hide comments](https://help.instagram.com/700284123459336), [Repost](https://help.instagram.com/1059575985490156), [Collabs](https://help.instagram.com/291200585956732), [Links](https://help.instagram.com/372819389498306), [Saved collections](https://help.instagram.com/8118957394782801)
- Instagram: [Favorites and Following](https://about.instagram.com/blog/announcements/favorites-and-following), [Ranking explained](https://about.instagram.com/blog/announcements/instagram-ranking-explained), [Reposts](https://about.instagram.com/blog/announcements/instagram-new-features-connect-friends)
- Facebook Help: [Audience selector](https://www.facebook.com/help/211513702214269), [Share photos](https://www.facebook.com/help/187741037945488), [Text backgrounds](https://www.facebook.com/help/1824001514537829/), [Page access](https://www.facebook.com/help/289207354498410), [Saved](https://www.facebook.com/help/407780656369259)
- Meta: [Feed ranking system card](https://transparency.meta.com/features/explaining-ranking/fb-feed), [Feed ranking approach](https://transparency.meta.com/features/ranking-and-content/), [Composer redesign 2025](https://about.fb.com/news/2025/12/making-it-easier-to-create-discover-and-share-content-on-facebook/), [Default audience](https://about.fb.com/news/2014/05/making-it-easier-to-share-with-who-you-want/), [Hide like counts](https://about.fb.com/news/2021/05/giving-people-more-control/), [Reactions design](https://medium.com/designatmeta/reactions-not-everything-in-life-is-likable-5c403de72a3f)
- Meta developers: [Content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing), [Media publish](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media_publish)
- Meta engineering: [Facebook Lite](https://engineering.fb.com/2016/03/09/android/how-we-built-facebook-lite-for-every-android-phone-and-network/), [Improving Facebook on Android](https://engineering.fb.com/2014/06/19/android/improving-facebook-on-android/), [Preview photos](https://engineering.fb.com/2015/08/06/android/the-technology-behind-preview-photos/)
- Groups: [Post approvals](https://www.facebook.com/community/establishing-membership-and-rules/how-to-use-post-approvals-to-speed-up-moderation-in-facebook-groups/), [Admin Assist](https://www.facebook.com/help/messenger-app/436275657385753)
- Business Suite: [Drafts](https://en-gb.facebook.com/business/help/1231615505304698), [Comparison](https://buffer.com/resources/buffer-vs-meta-business-suite/)
- Design references: [Instagram design breakdown](https://brands.nickharty.com/instagram), [Stories viewer design](https://completefrontend.com/system-design/problems/stories-viewer)
