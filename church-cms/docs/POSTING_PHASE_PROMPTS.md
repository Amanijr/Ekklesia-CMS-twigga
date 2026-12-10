# Posting & Feed — Phase Execution Prompts

Copy one prompt into a **new chat** per phase. Run phases in this order and review each before starting the next:

`B1 → D → B2 → B3 → B4 → B5 → C → E → F`

Plan: `church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md`

Current persistence is Twigga Document DB (ADR-0005). Phase F and any later posting work store documents under `churches/{churchId}/…`. SQL migration steps in the shipped-phase prompts are historical.

---

## Shared rules (already included in every prompt below)

These are repeated inside each prompt so every chat is self-contained.

---

## Phase B1 — Media foundation

```
Implement Phase B1 (Media foundation) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

READ FIRST (in full):
- The plan: Sections 3.3 (known bugs), 5 (decisions), 6 (architecture), 7 (Definition of Done), and the whole "Phase B1" section.
- Existing code: src/modules/media/{service,local-store,repository}.ts, src/app/api/v1/media/[id]/content/route.ts, src/modules/pastoral/{media-library,file-detect,schemas,db-schema}.ts, src/modules/member-home/{feed,feed-types,post-mappers}.ts, src/app/(member)/home/home-client.tsx, src/app/(member)/spiritual-growth/[id]/pastoral-content-reader.tsx, src/app/(admin)/admin/pastoral/pastoral-studio-client.tsx, drizzle/0048_pastoral_engagement.sql (RLS pattern).

GOAL:
Fast, private, reliable media. Fix iPhone video playback (no Range support today).

DO, IN ORDER (track each as a todo):
1. Range streaming: parseRangeHeader helper (src/modules/media/range.ts), stream reads in local-store, 206/416/200 responses with Accept-Ranges and Content-Range on GET /api/v1/media/:id/content; support ?size=thumb|card|full.
2. Migration 0050_media_pipeline.sql via pnpm db:generate: pastoral_content_media alt_text, aspect (16:9|4:5|1:1), focal_x/focal_y (0..1), poster_media_asset_id, external_provider/external_url/external_id, media_asset_id nullable with CHECK; new media_upload_sessions table. Add ENABLE + FORCE RLS and tenant_isolation policies like 0048. Update Drizzle schemas.
3. Image pipeline with sharp (ask me for network permission to install): auto-rotate, strip ALL metadata incl. GPS, sanitized original, WebP variants 320/720/1440 (never upscale), ~200-byte blur data URL, limitInputPixels 40MP; store in media_assets.metadata; wire into pastoral upload and generic image upload; failures fall back to original.
4. Resumable uploads (>8 MB): upload-sessions create / PUT chunk (idempotent) / GET status / complete; 5 MB chunks; 24h expiry + sweep; reuse detectPastoralFile + SHA-256 dedupe.
5. YouTube links: parseYouTubeUrl (watch, youtu.be, live, shorts, m.); store provider/id/url; thumbnail from i.ytimg.com; play via youtube-nocookie only.
6. Video poster + duration captured client-side; poster uploaded through the pipeline; server validates duration (0 < d ≤ 4h).
7. Shared upload helper src/app/(admin)/_lib/media-upload.ts (prepareImage resize 2048px @0.82, prepareVideo, uploadFile with progress, retry, resume). Use it in the studio Upload tab.
8. DTO + rendering: add variants, blurDataUrl, altText, aspect, focal, posterUrl, durationSeconds, external to feed and reader media (batched, no N+1). Home card uses srcset/sizes/lazy/async/blur/focal/fixed aspect. Reader: poster, preload="metadata", playsInline, no autoplay; YouTube lite facade (thumbnail → iframe on tap).
9. Backfill script scripts/backfill-media-variants.mjs (batches of 20, resumable, --dry-run).
10. Tests: range.test.ts, image-pipeline.test.ts (fixture JPEG with GPS → none after), external-video.test.ts, upload-sessions.test.ts, mapper media fields; smoke scripts/smoke-pastoral-media.mjs.
11. i18n en + sw for all new strings; docs updates.

DO NOT:
- Add autoplay, filters, transcoding/HLS, or object storage.
- Change locked decisions in Section 5. If code contradicts the plan, stop and ask me.
- Start Phase D.

FINISH WITH:
- Run: pnpm typecheck, pnpm lint, pnpm test, pnpm i18n:check, the new smoke script, and apply the migration locally (pnpm db:migrate:local).
- Browser check at 390x844 and desktop: feed images load as ~720px WebP with blur; a video plays and seeks; YouTube plays after tap.
- Fill the Meta benchmark rows for B1 (Section 9: items 1–10) as Match / Intentional difference / Gap.
- Run the B1 UAT script (Section 10) and record results in docs/UAT_CHECKLIST.md.
- Update docs/PASTORAL_CONTENT_FOUNDATION.md, docs/MEMBER_FEED_POST_MODEL.md, and mark Phase B1 status in the plan.
- Stop and report: what was built, checks passed/failed, anything deferred, and screenshots.
```

---

## Phase D — Feed engagement

```
Implement Phase D (Feed engagement) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phase B1 is complete (check the plan status and code). If not, stop and tell me.

READ FIRST (in full):
- The plan: Sections 3.3, 4, 5, 7, and the whole "Phase D" section.
- Visual reference: docs/ekklesia/visual-reference-member-side.jpg (layout/hierarchy; keep Ekklesia tokens and the real BrandMark).
- Existing code: src/modules/pastoral/{engagement,member-library,repository,constants}.ts, src/app/api/v1/member/pastoral/contents/[id]/{reactions,comments,bookmark}/route.ts, src/modules/member-home/{feed,feed-types,post-mappers}.ts, src/app/(member)/home/home-client.tsx, src/app/(member)/spiritual-growth/[id]/pastoral-content-reader.tsx, src/app/_ekklesia/ui/dialog.tsx, src/app/_ekklesia/icons/icon-paths.tsx.

GOAL:
Members Amen, react, comment and save directly from Home cards.

DO, IN ORDER (track each as a todo):
1. Add isPastoralVisibleToMember(db, ctx, personId, contentId) single-query audience check; replace assertPublishedVisible (engagement.ts) and assertContentVisible (member-library.ts). Fixes the 200-row limit bug.
2. Reactions PUT/DELETE support ?view=summary → { reactionTotal, myReaction }.
3. Feed batch-loads bookmarks → engagement.saved; add showCounts (true for official). Update server + client types.
4. New src/app/(member)/_shared/post-card/: header (author mark, name, badge, time, ⋯), media (B1 rendering, carousel dots + 1/n), action row Amen · Comment · [share slot hidden until Phase C] · Save (right), soft counts line, title + 2-line caption + "more", "View all N comments". Announcements keep the notice card. Replace FeedCard on Home.
5. Reaction button: pure nextReactionState(current, action) in reaction-state.ts (tap: null→amen, any→null; pick: same→null, else code). Long-press 450ms / right-click opens a role="menu" tray with 4 menuitemradio; Enter/Space = tap; ArrowUp or "More reactions" opens tray; Esc closes and restores focus. Optimistic update + rollback + toast. One-time hint "Hold for more responses" (localStorage). Small bounce; none under prefers-reduced-motion. Add praying-hands Amen icon; gold active state from brand tokens (not red).
6. Extract comment UI from the reader into src/app/(member)/_shared/comments/ and reuse it in a CommentSheet (Dialog sheetOnMobile) with "Open full post". Hide Comment/Reply when disabled per post.
7. Save toggle (bookmark API) optimistic + toast "Saved to your library" linking to the library.
8. i18n en + sw for all new strings.
9. Tests: reaction-state.test.ts, visibility helper (unit member / non-member / post older than newest 200), saved flag mapping, summary response; smoke: react from feed → reload persists.

DO NOT:
- Add double-tap to react, share button behaviour (Phase C), ranking, or public per-reaction breakdown on cards.
- Change announcements' behaviour.
- Start Phase B2.

FINISH WITH:
- pnpm typecheck, pnpm lint, pnpm test, pnpm i18n:check, smoke script.
- Browser check at 390x844: tap Amen, long-press tray, keyboard flow, comment sheet, save, reload persistence; screenshots embedded in your report.
- Meta benchmark rows 11–19 (Section 9).
- D UAT script (Section 10) recorded in docs/UAT_CHECKLIST.md.
- Update docs/MEMBER_FEED_POST_MODEL.md and docs/PASTORAL_CONTENT_FOUNDATION.md; mark Phase D status in the plan.
- Stop and report. Do not start the next phase.
```

---

## Phase B2 — Composer

```
Implement Phase B2 (Composer) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phases B1 and D are complete. If not, stop and tell me.

READ FIRST (in full):
- The plan: Sections 2.1 (composer research), 4, 5 (decisions 6–14, 17), 6, 7, and the whole "Phase B2" section.
- Existing code: src/app/(admin)/admin/pastoral/{pastoral-studio-client,content-editor-dialog}.tsx, src/modules/pastoral/{schemas,service,repository,policies,db-schema,mappers}.ts, src/modules/organisation (organisational_units, leadership), src/modules/events/db-schema.ts (events.location), src/modules/churches/settings-schema.ts, src/modules/member-home/{feed,post-mappers}.ts, the B1 upload helper src/app/(admin)/_lib/media-upload.ts.

GOAL:
Full-page, media-first composer like Meta Business Suite, with Post as, Where & who, English/Swahili, links, safe publishing and robust drafts.

DO, IN ORDER (track each as a todo):
1. Migration 0051_pastoral_composer.sql: pastoral_contents authoring_unit_id, event_id, venue_id, edited_at, share_enabled (default true), primary_language (default 'en'); new pastoral_content_translations (unique content_id+language), pastoral_content_ministry_tags, church_venues (unique church_id + lower(name)); RLS on all new tables. Versions snapshot must include translations, tags and links. Venue seed from distinct events.location (idempotent).
2. Schemas/service: authoringUnitId, eventId, venueId, ministryTagIds, translations.sw, shareEnabled, media altText/aspect/focal/poster/external. Policy assertCanPostAs (church-wide publish → any unit; ministry leaders → own units; Church (null) → church-wide write). Validate event/venue/tags belong to the church.
3. GET /api/v1/pastoral/contents/:id/reach → { estimatedMembers } (aggregate only).
4. POST /api/v1/pastoral/contents/:id/preflight → warnings with codes: no_cover, title_truncated, summary_truncated, image_too_small, aspect_mismatch, missing_alt_text, video_without_poster, missing_translation, empty_body.
5. Venues API GET/POST/PATCH /api/v1/church/venues + a small Settings UI section.
6. Member feed + reader: choose translation by viewer locale with fallback; expose author (church/ministry + logo), links.event, links.venue, links.ministryTags.
7. Route src/app/(admin)/admin/pastoral/compose/[id]/page.tsx: left step list with per-step status, centre form, right preview placeholder (real preview is B3), sticky action bar.
   Steps: Start (type picker + From upload; templates come in B5) → Media (dropzone, library picker, reorder with drag + keyboard, aspect from first item, focal point, rotate/brightness/contrast/warmth via canvas before upload, alt text, poster, YouTube URL, max 10 images) → Words (type-specific fields ported from the dialog, character counters with card truncation markers, English | Swahili tabs) → Where & who (Post as, surface chips with one-line explanations, audience all/selected ministries + live reach, event, venue, ministry tags) → Interactions (reactions, comments, replies, share) → Review (preflight list linking to steps).
8. Action bar: Save draft with autosave status, Schedule (church timezone), primary Publish or Submit for approval by permission. Publish confirmation shows surfaces, estimated members and whether a notification is sent.
9. Drafts: autosave debounce 1.5s; offline queue in localStorage keyed by content id, sync on reconnect; leave guard (beforeunload + in-app navigation); don't create blank untouched drafts.
10. Studio Create/Edit open the composer. Remove content-editor-dialog.tsx only after feature parity is verified.
11. i18n en + sw (step titles, helper text, chips, one key per preflight code, confirmation, venues).
12. Tests: assertCanPostAs matrix, translation resolution, each preflight rule, reach aggregate only, venue/event cross-church rejection; smoke scripts/smoke-pastoral-composer.mjs (create with media + sw + post as ministry → submit → approve → member feed in sw).

DO NOT:
- Add co-authors, AI writing, active-times suggestions, filters, or giving-fund links.
- Allow tagging individual members.
- Build the real preview (B3) or templates (B5).

FINISH WITH:
- pnpm typecheck, pnpm lint, pnpm test, pnpm i18n:check, smoke, migration applied locally.
- Browser check of the full composer flow on desktop and 390x844; screenshots in your report.
- Meta benchmark rows 20–23, 25–27 (Section 9).
- B2 UAT items (Section 10) recorded in docs/UAT_CHECKLIST.md.
- Update docs and mark Phase B2 status in the plan.
- Stop and report.
```

---

## Phase B3 — Real preview

```
Implement Phase B3 (Real preview) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phase B2 is complete. If not, stop and tell me.

READ FIRST:
- The plan: Sections 5, 7 and the whole "Phase B3" section.
- Code: src/app/(member)/_shared/post-card/*, src/app/(member)/_shared/comments/*, src/app/(member)/spiritual-growth/{spiritual-growth-client.tsx,[id]/pastoral-content-reader.tsx}, src/app/(member)/notifications/notifications-client.tsx, the composer route from B2, src/modules/member-home/post-mappers.ts.

GOAL:
The composer preview renders the exact member components; staff can preview on a real phone via a private 24h link.

DO, IN ORDER:
1. Make PostCard, reader body, Spiritual Growth tile and notification row pure presentational components (data via props; no member-only hooks inside). Keep member pages working unchanged.
2. Preview DTO: map the draft to the Post DTO using the same mapper logic (shared function or GET /api/v1/pastoral/contents/:id/preview-dto). Snapshot-test that preview DTO == feed DTO for the same content.
3. Composer preview pane: phone frame 390x844 (scaled), tabs Home card · Reader · Spiritual Growth tile · Notification; toggles English/Swahili and phone/tablet; engagement controls rendered disabled.
4. Migration 0052_pastoral_preview_tokens.sql (token_hash, expires_at, revoked_at, created_by; RLS).
5. POST /api/v1/pastoral/contents/:id/preview-links (32-byte random token, store SHA-256, 24h) and DELETE …/preview-links/:linkId; audit both.
6. Page /preview/[token]: validate hash + expiry + not revoked + same-church signed-in staff; read-only reader; noindex.
7. "Preview on my phone" button copies the link; list active links with revoke.
8. i18n en + sw.
9. Tests: token expiry, revoke, wrong church, hash comparison; DTO parity snapshot.

DO NOT:
- Allow preview links for signed-out users or other churches.
- Change member-facing behaviour.

FINISH WITH:
- All Section 7 checks; browser comparison of preview vs live member rendering in both languages (screenshots side by side).
- Meta benchmark row 24.
- B3 UAT recorded; docs updated; Phase B3 status marked.
- Stop and report.
```

---

## Phase B4 — Posts list, Planner, live edit

```
Implement Phase B4 (Posts list, Planner, live edit) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phases B2 and B3 are complete. If not, stop and tell me.

READ FIRST:
- The plan: Section 5 (decision 6), Section 7, and the whole "Phase B4" section.
- Code: src/modules/pastoral/{service,repository,schemas,policies}.ts (versions, publish/schedule/unpublish), src/app/api/v1/pastoral/contents/**, src/app/(admin)/admin/pastoral/pastoral-studio-client.tsx, the composer, approvals integration (subject_type=pastoral_content), src/app/(member)/_shared/post-card/*.

GOAL:
Staff manage all posts in one list and a Planner calendar; publishers fix published posts live with an "Edited" label; risky changes go through approval.

DO, IN ORDER:
1. Extend GET /api/v1/pastoral/contents with filters status[], from, to, authoringUnitId, contentType, q + cursor; include cover thumb, audience summary, surfaces, dates.
2. PATCH /api/v1/pastoral/contents/:id/live (pastoral_content:publish; status published or scheduled). Allowed: title, summary, body, type-specific text, translations, cover, media alt/aspect/focal/poster, event, venue, ministry tags, interaction toggles. Return 409 requires_approval for: audience widening, content type change, author change, adding Notification surface. Write version snapshot, audit pastoral_content.live_edited, set edited_at; send NO notification.
3. Guided "Request change" flow in the UI for 409 cases (unpublish → apply → submit for approval) using existing endpoints.
4. GET /api/v1/pastoral/contents/:id/versions/:a/diff/:b → per-field before/after; side-by-side diff in the composer Versions panel → Restore.
5. Studio "Posts" tab: status tabs (Drafts · Pending · Scheduled · Published · Archived), filters, rows with cover/title/type/author/audience/date/status pill, actions Edit, Preview, Duplicate, Schedule, Unpublish.
6. Planner: week/month calendar of scheduled + published; drag to reschedule (pastoral_content:schedule only) with confirmation; keyboard-accessible Reschedule dialog alternative.
7. Members: "Edited" next to the time on cards and reader when editedAt is set (tooltip with date).
8. i18n en + sw.
9. Tests: allowed vs disallowed live fields, widening detection, audit + version written, diff output, planner permission.

DO NOT:
- Re-notify members on live edits.
- Let non-publishers edit live.

FINISH WITH:
- All Section 7 checks; browser check of list, planner drag + keyboard, live edit, blocked widening.
- Meta benchmark rows 28–29.
- B4 UAT recorded; docs updated; Phase B4 status marked.
- Stop and report.
```

---

## Phase B5 — Templates

```
Implement Phase B5 (Templates) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phase B2 is complete (B3/B4 recommended). If not, stop and tell me.

READ FIRST:
- The plan: Section 5 (decision 8), Section 7, and the whole "Phase B5" section.
- Code: composer route and Start step, src/modules/pastoral/{schemas,service,constants}.ts, public/brand/imagery/*, BrandMark, the B1 upload helper.

GOAL:
Staff start posts from built-in or church templates and design branded verse cards.

DO, IN ORDER:
1. src/modules/pastoral/templates.ts: built-ins with en/sw name/description keys, defaults (surfaces, interactions, aspect, fields) and field prompts: Sunday sermon recap, Daily verse, Weekly devotional, Call to prayer, Bible study guide, Ministry update, Event recap.
2. Migration 0053_pastoral_templates.sql (name, content_type, payload jsonb, archived_at; unique active name per church; RLS).
3. Template payload schema derived from the create schema minus audience, event, venue, schedule (translations optional).
4. API GET/POST /api/v1/pastoral/templates, PATCH/DELETE /api/v1/pastoral/templates/:id (write; archive needs publish); audit create/archive.
5. Composer "Save as template" (strips audience-specific data); Start step gallery: Built-in | Our templates with thumbnails; applying prefills and jumps to Media.
6. Studio "Templates" tab: list, rename, archive.
7. Verse card designer (src/app/(admin)/admin/pastoral/verse-card/verse-card-designer.tsx): verse, reference, translation, background (ivory/forest/gold + worship photos), size 1:1 1080² or 4:5 1080×1350, alignment; canvas with brand fonts (await document.fonts.ready), auto-fit text, safe margins, small church mark; export WebP → upload via B1 helper → set as cover; alt text = verse + reference. Reachable from the Daily verse template and the Media step.
8. i18n en + sw.
9. Tests: payload validation, apply mapping, save-as-template strips audience, designer output dimensions.

DO NOT:
- Store audience, event, venue or schedule in templates.
- Use non-brand fonts or the mockup's alternate fish artwork.

FINISH WITH:
- All Section 7 checks; browser check of each built-in, a saved template, and a verse card export (screenshot of the generated image).
- Meta benchmark row 31.
- B5 UAT recorded; docs updated; Phase B5 status marked.
- Stop and report.
```

---

## Phase C — Share sheet

```
Implement Phase C (Share sheet) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phase D is complete (and share_enabled exists from B2). If not, stop and tell me.

READ FIRST:
- The plan: Sections 2.4, 5 (decision 4), 7, and the whole "Phase C" section.
- Code: src/app/(member)/_shared/post-card/*, the reader, src/modules/pastoral/analytics.ts, auth/session redirect handling, Next metadata usage in member pages.

GOAL:
Members share official posts by copy link, WhatsApp or the phone's share menu — without leaking content to non-members.

DO, IN ORDER:
1. Migration 0054_post_sharing.sql: pastoral_share_events (content_id, channel copy_link|whatsapp|native, created_at; NO person column; RLS).
2. Route /p/[contentId]: signed-out → sign-in then return; other church or outside audience → "This post isn't available"; else redirect to the reader.
3. Open Graph for /p/*: church name + "Shared from {church} on Ekklesia" + church logo only. Never title, body or media.
4. POST /api/v1/member/pastoral/contents/:id/share-events { channel } with visibility check and rate limit.
5. Respect share_enabled; make engagementPolicy.shareEnabled real in the DTO.
6. Share button in the card's share slot and the reader → sheet (Dialog): Copy link (clipboard + toast), WhatsApp (wa.me with church name + link), More… (navigator.share when available). Record share event after the action.
7. Analytics: aggregate share totals by channel.
8. i18n en + sw.
9. Tests: link guard cases, OG tags contain no content, share event stores no person.

DO NOT:
- Add in-app repost.
- Put post content in link previews.

FINISH WITH:
- All Section 7 checks; mobile browser check of all three channels.
- Meta benchmark rows 33–35.
- C UAT recorded; docs updated; Phase C status marked.
- Stop and report.
```

---

## Phase E — Member posts

```
Implement Phase E (Member posts) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phases D and C are complete. If not, stop and tell me.

READ FIRST:
- The plan: Sections 2.5, 4, 5 (decisions 2, 18), 7, and the whole "Phase E" section.
- Security rules: docs/cms-cursor-kit/.cursor/rules/30-security-privacy.mdc.
- Code: src/modules/churches/settings-schema.ts, src/modules/access-control/{permission-catalogue,permissions}.ts + SoD tests, src/modules/people/db-schema.ts (date_of_birth), src/modules/pastoral/engagement.ts (patterns to mirror), src/modules/member-home/{feed,post-mappers}.ts, src/app/(member)/_shared/post-card/*, scripts/seed-dev.sql.

GOAL:
Opt-in, moderated member posts that never look official, with safeguarding for minors.

DO, IN ORDER:
1. Settings memberPosts { enabled false, audience my_ministries|church, dailyLimit 3, holdLinks true, keywords [] }.
2. Permission member_posts:moderate in the catalogue; seed to senior pastor, pastoral leadership, church administrator; update SoD tests.
3. Migration 0056_member_posts.sql: member_posts (status pending|published|declined|removed, decline_reason, hold_reason, published_at, edited_at), member_post_media (images only, max 4, alt text), member_post_reactions, member_post_comments (one reply level), member_post_reports; RLS on all.
4. Eligibility: setting enabled; active member; date_of_birth present and age ≥ 18 (missing DOB → blocked with "Ask the church office to confirm your details"). No tagging people. Links held when holdLinks; keywords held. Daily limit.
5. Member APIs: create, list mine, edit/resubmit (declined only), delete own, react, comment, report.
6. Moderation APIs: pending queue, approve, decline with reason (author notified in-app), remove published, reports queue.
7. Feed: member_post mapper; author.kind 'person'; "Member post" badge; engagement.showCounts false.
8. Member UI: simplified composer (text, up to 4 photos via B1 helper + light edit, audience per setting, preview, Submit); "My posts" with status, decline reason, Edit & resubmit.
9. Studio "Moderation" tab: Pending (approve / decline with canned reasons), Reports, Settings; show oldest pending age.
10. i18n en + sw.
11. Tests: off-by-default, age gate (under 18, missing DOB), hold rules, decline → resubmit, counts hidden; RBAC isolation smoke.

DO NOT:
- Enable member posts by default or for minors.
- Add DMs, people tagging, follower counts, or public counts on member posts.

FINISH WITH:
- All Section 7 checks incl. pnpm db:smoke:rbac.
- Browser check: disabled church, enabled flow end to end, minor blocked.
- Meta benchmark rows 36–37.
- E UAT recorded; docs updated; Phase E status marked.
- Stop and report.
```

---

## Phase F — Highlights rail (optional)

```
Implement Phase F (Highlights rail) from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.

PRECONDITION: Phase B2 is complete and I have confirmed F is wanted. If not, stop and ask me.

READ FIRST:
- The plan: Sections 2.2 (Stories), 5, 7, and the whole "Phase F" section.
- Visual reference: docs/ekklesia/visual-reference-member-side.jpg.
- Code: composer, src/app/(member)/home/home-client.tsx, B1 media rendering, pastoral audience helpers.

GOAL:
24-hour church/ministry highlights rail on Home with an accessible full-screen viewer.

DO, IN ORDER:
1. Migration 0057_highlights.sql: pastoral_highlights (authoring_unit_id, media_asset_id, caption, audience, expires_at, archived_at) and pastoral_highlight_views (unique highlight+person; private); RLS.
2. Composer option "Also add to Highlights" (image or ≤60s video); 24h expiry; staff archive.
3. APIs: GET /api/v1/member/highlights (tray: authors with unseen flag + count, unseen first), GET …/highlights/:authorKey, POST …/highlights/views (batch, idempotent).
4. Home rail: author rings gold = unseen, grey = seen; accessible names.
5. Viewer: full screen, segmented progress (image 5s, video length), tap right ⅔ next / left ⅓ back, hold pause, swipe down close, keyboard ←/→/Space/Esc, pause when tab hidden; mark seen only when displayed; batch views with sendBeacon on close.
6. Pure navigation function with edge-case tests.
7. i18n en + sw.
8. Tests: navigation edges, expiry filter, views never exposed to staff APIs.

DO NOT:
- Add personal member stories or view lists for staff.

FINISH WITH:
- All Section 7 checks; browser check on phone; screenshots.
- Meta benchmark rows 38–39.
- F UAT recorded; docs updated; Phase F status marked.
- Stop and report.
```

---

## Review prompt (use after any phase)

```
Review Phase <X> against church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.
Check every numbered step and acceptance item for that phase, Section 7 (Definition of Done), and the phase's Meta benchmark rows in Section 9.
Run pnpm typecheck, pnpm lint, pnpm test, pnpm i18n:check and the phase's smoke script.
List anything missing, wrong or risky, ordered by severity, with file references. Do not change code.
```

## Resume prompt (if a chat ran out mid-phase)

```
Continue Phase <X> from church-cms/docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md.
First inspect the code and git diff to see which numbered steps are already done; list done vs remaining. Then complete only the remaining steps and the FINISH WITH checks from church-cms/docs/POSTING_PHASE_PROMPTS.md for Phase <X>. Stop at the end of the phase.
```
