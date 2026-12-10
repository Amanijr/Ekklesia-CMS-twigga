# CrossLife pilot — UAT checklist

**Source:** MVP acceptance snapshot in `docs/CMS_Business_Analysis/01_product/02_MVP_SCOPE_SHEET.md` §8  
**Pilot church:** CrossLife Mission Network (configuration / fixtures only — not production seed)  
**Auth:** Until ADR-0002 is Accepted, API UAT uses signed-off **dev headers** in a non-production environment only.

Legend: **Pass** / **Fail** / **Blocked** / **Deferred (known gap)**

| # | Criterion | API / area available now | Result | Notes |
|---|---|---|---|---|
| 1 | Admin can configure church structure (departments/ministries/programmes) without code changes for labels | `/organisational-units`, programmes; `/churches/current` + `/settings` | | |
| 2 | Leadership appointments (Senior Pastor appoint/remove) | `/positions`, `/appointments`, `/appointments/{id}/end` | | |
| 3 | People create/read/update | `/people`, `POST /people/{id}/contacts` | | |
| 4 | Households + members | `GET/POST /households`, `GET/PATCH /households/{id}`, members, children | | |
| 5 | Membership statuses visitor/active/inactive + me | `GET/POST /memberships`, `GET /memberships/{id}`, `POST /memberships/{id}/status`, `/memberships/me` | | |
| 6 | Membership approval by pastoral + admin leaders | `/membership-applications` (+ `/decision`), `/memberships/[id]` status + `/status-history` | | UI `/admin/memberships/applications` |
| 7 | Ministry join (multi) + leader decision + pastoral visibility | `/participation-requests`, `/participation-requests/me`, decision, participations | | UI `/admin/ministries/requests` (GET `/participation-requests` approver queue) |
| 8 | Events calendar + registration | `/events`, event-types (incl. Sunday Service), posters, `/events/{id}/registrations` (+ `/me` cancel); admin UI `/events` | | UI registrations panel on `/admin/events/[id]` |
| 9 | Attendance: QR, headcount, roll call, aggregates, absence, family views, nudges | Sessions + headcount/roll-call + day aggregates + QR UI (`Attendance QR` on event, manage-session panel → `/check-in?token=`) + absence + corrections; `GET /attendance/me` (calendar/band/suggestedNudge), `GET /attendance/family`, `GET /attendance/stats/leadership`; Sunday hub + capture workspace; family view, corrections and nudge UI shipped | | UI `/admin/attendance` (Today hub), `/admin/attendance/capture`, `/admin/attendance/absences`, `/admin/attendance/corrections`; member `/attendance`, `/attendance/family` |
| 9b | Sunday attendance flow (hub → capture → finalize → correction) | See **Sunday flow UAT** below; API smoke `pnpm db:smoke:attendance-sunday` (+ optional `BASE_URL=…` HTTP) | | |
| 10 | Projects with period/goal (+ optional money link) | `/projects`, assignments, contributions, `/projects/{id}/interest`, interest decision | | UI `/admin/projects` (+ detail); member `/projects` |
| 11 | Accounting: funds, CoA/accounts, years, journals post, dual-control intent | `/funds`, `/financial-years` (+ `/close`), `/journals` (+ `/post`, `/reverse`) | | UI `/admin/finance/accounts`, `/admin/finance/journals` (GET `/journals` list) |
| 11b | Finance Phase 1 makeup: categories, financial accounts, settings, posted overview, seed | `/finance-categories`, `/financial-accounts`, `/finance/overview`, `/finance/seed-makeup`; PATCH funds/accounts; deactivate keeps history | | UI `/admin/finance/settings`; overview uses posted journals; seed creates labels only (no balances) |
| 12 | Offerings + pledges + follow-ups + applications (manual; gateway deferred) | `/offerings` (+ verify/reject/post), `/offerings/summary`, `/pledges`, follow-ups, `/pledges/{id}/applications`, `/pledges/unpaid`, `/member/giving/gifts` | | Income: recorded→verified→posted (SoD); tithe personId redacted without `people:read_restricted`; member sees own gifts; UI Record payment on `/admin/finance/pledges` |
| 13 | Member cannot access finance | RBAC deny on finance perms | | |
| 14 | Expenses dual-control + pay step + leadership reports (incl. R-SP-03, R-FIN-01, unit packs) + budgets + appointment requests + minutes + saved reports + SP delegation | `/expenses` (+ `/submit`, `/pay`; `/post` alias), `/approval-requests`, `/reports/*`, `/budgets`, `/appointment-requests`, `/meeting-minutes`, `/saved-reports`, `/delegations` | | Approve does not post; pay requires `disbursements:pay` and payer ≠ approver |
| 14b | Silent ministry partnerships (confidential) | `/partnerships`, `/partnerships/{id}/decide`, `/partnerships/{id}/contributions`, `/partnerships/contributions/pending`, `/partnerships/contributions/{id}/decide`, `/partnerships/aggregates` | | CFS confidential; FO no auto access; ministry aggregates ≥N (default 3); member self on Giving |
| 14c | Budget submit/approve + cashbook transfers | `/budgets/{id}/submit`, `/approval-requests` (subject `budget`), `/account-transfers` | | Draft/rejected → submit; CFS `budgets:approve`; FO/CFS `transfers:write` posts balanced FA journal |
| 14d | Basic bank/cash/momo reconciliation | `/account-reconciliations`, `/clears`, `/complete`, `/cancel` | | One open recon per FA; complete only when beginning + cleared net = statement; cleared lines locked to completed recon |
| 14e | Finance department hardening | `pnpm db:smoke:finance-department` + SoD template tests | | Offering verify/post; expense approve≠pay; transfer balanced; recon complete; budget approve; tithe person_id stored but API-redacted without `people:read_restricted` |
| 14f | Approval / budget auto-approve caps (FIN-CFG-08) | Finance Settings → Approvals; `GET/PATCH /finance/approval-caps` | | Empty = always dual-control; under cap → `approved` + audit `*.auto_approved`; expense still needs pay by another officer |
| 14g | Giving & Member Side (private notes, tithes, partnerships verify→ledger, statements PDF, query queue) | `/giving` tabs; `/admin/finance/giving-queries`; exports `finance_partnership_contributions` + `finance_giving_queries`; `pnpm db:smoke:giving-member` | | Private notes never GL; statements official-only; partnership verify posts journal + due paid/partial; queries resolve without editing gift rows; partnership CSV omits person_id |
| 14b | Announcements DEC-032: audiences, church-wide submit → approval, unit publish / publish_direct | `/announcements`, submit, publish, `/announcements/{id}/reject`, `/approval-requests` | | UI `/admin/approvals` for church-wide approval |
| 15 | Message templates + announcements + communication preferences | `/message-templates`, announcements, `/communication-preferences/me` | | |
| 16 | SMS/WhatsApp leadership blasts via **Briq** + delivery webhooks | `/message-jobs`, `/dispatch`, `/webhooks/briq`; stub OK without keys | | Set `NOTIFY_PROVIDER=briq` + Briq env for live |
| 17 | Excel member import (validate → preview → commit) | `/imports/members`, validate, preview, commit | | UI `/admin/people/import` (CSV saved from Excel) |
| 18 | Portal self-edit (phone/email/photo/language/directory opt-in) | `GET/PATCH /people/me` | | Portal UI polish TBD |
| 19 | Opt-in directory (name + photo + ministry only) | `GET /directory` | | |
| 20 | UI English + Swahili | Phases 0–6 complete (full UI sweep; ~2050 catalog keys; CI parity) | Pass | See `docs/I18N.md`; run `pnpm i18n:check` |
| 21 | Cross-church isolation (other tenant → 404) | Tenant path + service tests; re-run on the pilot Twigga project | | |
| 22 | RBAC matrix matches product docs for exercised endpoints | Seed roles (`church_administrator`, `member`, `finance_officer`) + permission checks; `GET /roles`, role-assignments | | See API_PATH_ALIASES.md for actor IDs |
| 23 | Audit of high-impact actions visible/queryable | `GET /audit-events` (`audit:read`); metadata sanitized | | UI `/admin/audit` |
| 23b | CSV exports (people / attendance / finance pack) as permitted | `POST /exports` (`exports:run` + domain read) | | Date range for attendance + finance kinds; finance pack: offerings (legacy `finance`), expenses, journals, pledges, trial balance, partnership contributions, giving queries; offerings + partnership contributions never export person_id |
| 24 | Real login (no `x-dev-*`) | Member: email or phone + PIN; Admin: PIN then OTP; fixtures via `pnpm twigga:seed` | Ready | TOTP apps deferred |

## Sunday flow UAT

Manual script for the new Sunday attendance path (hub + capture + member correction). Use seed admin + member (or pilot equivalents). Mark each step **Pass** / **Fail** / **Blocked**.

| Step | Action | Expect |
|---|---|---|
| 1 | Admin opens **Attendance Today** hub at `/admin/attendance` | Today’s Sunday service (or next scheduled) is listed; leadership strip / follow-ups visible |
| 2 | Open or continue today’s service → land on `/admin/attendance/capture?session=…` (or open via dialog then capture) | Capture workspace loads for an **open** session; hub → capture navigation works |
| 3 | Issue / show QR from capture (or manage-session QR) | QR panel / token available for public `/check-in?token=` |
| 4 | Mark **3 people** present (roster / roll-call) | Three records show present; counts update |
| 5 | Change **one** person to **late** | Same person upserts to late (no duplicate row) |
| 6 | **Finalize** the session | Session status finalized; hub shows finalized; day aggregate refreshed |
| 7 | Member opens own attendance (`/attendance`) → **Request correction** for that service | Correction CTA works; pending request appears |
| 8 | Admin hub **Corrections inbox** → **Approve** (while session still finalized; no reopen required) | Request approved; presence updated; day aggregate / member calendar (`GET /attendance/me`) reflects change |
| 9 | (Optional) Hub **Reopen** → edit one record → finalize again | Reopen clears finalized; record edits allowed; re-finalize succeeds |
| 10 | Member **family** empty / populated states (`/attendance/family`) | Empty state copy when no household link; otherwise family rows |

**Automation:** `pnpm db:smoke:attendance-sunday` (DB lifecycle). With app running and `ALLOW_DEV_AUTH=1`: `BASE_URL=http://127.0.0.1:3000 pnpm db:smoke:attendance-sunday` also exercises open → upsert → batch → finalize → reopen → record → correction approve over HTTP.

## Reporting & Approvals UAT

Manual script for Approvals hub + R-SP-02 demography + attendance export. Mark each step **Pass** / **Fail** / **Blocked**. Out of scope: uploading report files, approving a catalogue run, multi-approver / amount-threshold dual control.

| Step | Action | Expect |
|---|---|---|
| 1 | Finance officer submits an expense | Request appears in `/admin/approvals` pending inbox |
| 2 | Same requester opens Approvals and tries to approve | SoD message: “You submitted this — another leader must decide.” Approve controls disabled / blocked |
| 3 | Senior Pastor / pastoral / finance steward approves or rejects | Expense → `approved`/`rejected` only (no journal); announcement publishes on approve |
| 3b | Different finance officer pays approved expense | `POST /expenses/{id}/pay` → journal + `posted`; blocked if same user approved |
| 4 | Church-wide announcement submitted for approval | Appears in Approvals; SoD holds for submitter |
| 5 | Queues strip on Approvals | Counts + links for membership applications, unit joins, appointments, corrections, absences navigate correctly |
| 6 | Dashboard **Needs attention** | Copy says pending decision (not “second approval”); CTA opens `/admin/approvals` |
| 7 | Run **R-SP-02** from `/admin/reports` (or dashboard attendance → report deep link) | Men / Women / Children + Visitors of-which; Present = Men+Women+Children |
| 8 | Export attendance CSV (`/admin/exports`) | Columns `service_date,men,women,children,visitors,total` (+ optional `breakdown_json`); total ≠ men+women+children+visitors |
| 9 | Smoke | `pnpm db:smoke:governance` asserts SoD actors differ + demography day aggregate + export column semantics |

**Automation:** `pnpm db:smoke:governance`.

## Member Services UAT

My Church → Services operational catalogue. Mark **Pass** / **Fail** / **Blocked**.

| Step | Action | Expect |
|---|---|---|
| 1 | Member opens `/church?tab=services` | Gathering times + Request a service cards + Go to shortcuts + My requests |
| 2 | Pastoral appointment → pick pastor → submit | Pending; appears in `/admin/care` |
| 3 | Pastor offers 2 slots → member picks one | Status scheduled; ICS download works |
| 4 | Submit testimony (twice) | Both listed; admin can approve / mark presented / decline |
| 5 | Financial aid (kind, reason, amount) | `pending_department` → dept approve → `/admin/finance/aid` → Start expense |
| 6 | SoD | Requester cannot department-decide / offer on own request |
| 7 | Shortcuts | Join ministry / Events / Attendance navigate; Giving coming soon |
| 8 | SMS opt-out | No SMS when `smsOptIn` false (stub/logs only) |

Out of scope: PDF letters, public testimony feed, Google Calendar OAuth, position `appointment_requests` reuse.

## Pastoral Content & Spiritual Growth UAT

| Step | Action | Expect |
|---|---|---|
| 1 | Studio Create/Upload → draft → publish (or approve) | Content live; Home feed + Spiritual Growth show it |
| 2 | Member opens reader | Bookmark / progress / private reflection work; private only to member |
| 3 | Reactions + comment + report | Restrained reactions; comment visible; report appears in Studio Moderate |
| 4 | Moderator hide/remove/dismiss | Comment hidden/removed; report closed |
| 5 | Create programme + attach published day items via API → publish | Programmes tab lists it; member can enrol / complete days |
| 6 | Notifications prefs pastoral opt-in | Off → no pastoral notices; on → unread appears in inbox + bell |
| 7 | Studio Analytics | Aggregates only; no person-level library/enrolment rows |

## Posting & Feed — Phase B1 (Media foundation) UAT

Run on phone-sized browser (390×844) and desktop, English + Swahili, synthetic data.

| Step | Action | Expect | Result |
|---|---|---|---|
| 1 | Upload a 12 MP JPEG with GPS → library; download original | Image in library; stored original has no GPS/EXIF | Automated: pipeline + smoke strip EXIF/GPS; device/library UAT pending |
| 2 | Upload a large MP4; interrupt mid-upload; resume | Completes from last chunk via upload session | API + client resume helper shipped; large-file interrupt UAT pending |
| 3 | Open post with native video on iPhone Safari | Plays; seek to ~50% works (Range 206) | Range 206 smoke OK; iPhone Safari UAT pending |
| 4 | Paste a YouTube live/watch URL on a draft → publish | Thumbnail on reader; one tap loads youtube-nocookie iframe | BE + reader lite facade shipped; publish path UAT pending |
| 5 | Home feed cover image | ~720px WebP (`?size=card`) with blur placeholder; fixed aspect | Code + backfill done; visual UAT pending |
| 6 | `pnpm db:smoke:pastoral-media` | `SMOKE_PASTORAL_MEDIA_OK` | **Pass** (2026-12-03) |

Automated (2026-12-03): `pnpm typecheck` pass · `pnpm i18n:check` pass · `pnpm test` pass (401) · `pnpm db:smoke:pastoral-media` pass · backfill ran (2 images). Full `pnpm lint` still fails on pre-existing React Compiler setState-in-effect / refs-during-render debt outside B1 backend; B1 media/module lint is clean.

## Posting & Feed — Phase D (Feed engagement) UAT

Run on phone-sized browser (390×844) and desktop, English + Swahili, synthetic data.

| Step | Action | Expect | Result |
|---|---|---|---|
| 1 | Tap Amen on a Home pastoral card | Gold active + count +1; reload persists | Code shipped; device UAT pending |
| 2 | Long-press → Thankful; tap again | Icon changes; cleared on second tap | Code shipped; device UAT pending |
| 3 | Keyboard: Tab Amen, Enter, ArrowUp tray, Esc | Tray opens/closes; focus returns | Code shipped; device UAT pending |
| 4 | Open comments sheet → comment → reply → delete own | Works without leaving Home | Code shipped; device UAT pending |
| 5 | Save → toast → Spiritual Growth library | Bookmark appears in library | Code shipped; device UAT pending |
| 6 | Announcement card | No Amen / Comment / Save row | Code shipped |
| 7 | `pnpm db:smoke:feed-engagement` | `SMOKE_FEED_ENGAGEMENT_OK` | **Pass** (2026-12-03) |

Automated (2026-12-03): `pnpm typecheck` · `pnpm i18n:check` · `pnpm test` · `pnpm db:smoke:feed-engagement` (DB react persist when seed present). Gaps closed: `ek-react-pulse` keyframes, PostCard ⋯ menu, save toast library link, More reactions control, ministry initials avatar, summary/visibility tests. Device UAT steps 1–5 still pending. Full-repo lint still pre-existing React Compiler debt.

## Meta feed post anatomy UAT

Phone-width (~390px). Compare to product IG/FB screenshots (Instagram order primary).

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Pastoral card with image | Order: header → media → actions → soft count → caption → view-all comments | Code shipped; device UAT pending |
| 2 | Unknown aspect | Media defaults to **4:5**, full-bleed in card | Code shipped; device UAT pending |
| 3 | Soft count | Visible on official when `showCounts`; **absent** on member posts | Code shipped; device UAT pending |
| 4 | Caption | Bold author + clamp + “more”; sits **under** actions | Code shipped; device UAT pending |
| 5 | Action row | Amen · Discuss · Share left · Save right; IG-like spacing | Code shipped; device UAT pending |
| 6 | Announcement | Still no action row; media/caption remain calm | Code shipped; device UAT pending |

## Posting & Feed — Phase B2 (Composer) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Studio Create → `/admin/pastoral/compose/new` | Full-page composer opens | Code shipped; device UAT pending |
| 2 | Media + YouTube + alt text + EN/SW words | Draft autosaves; Swahili version stored | Code shipped; device UAT pending |
| 3 | Post as ministry + event + venue + publish/submit | Confirmation shows reach; member feed localized | Code + smoke translation/venue; device UAT pending |
| 4 | Offline typing then reconnect | localStorage draft recovers | Code shipped; device UAT pending |
| 5 | Leave with unsaved changes | Browser leave guard | Code shipped; device UAT pending |
| 6 | `pnpm db:smoke:pastoral-composer` | `SMOKE_PASTORAL_COMPOSER_OK` | **Pass** (2026-12-03) |

Automated (2026-12-03): `pnpm typecheck` · `pnpm i18n:check` · `pnpm test` (421) · `pnpm db:migrate:local` (0051) · `pnpm db:seed:venues` · `pnpm db:smoke:pastoral-composer`. Honest gaps: crop/focal/canvas edit and media library picker are lighter than the written B2 ideal; venues Settings UI not added (API + composer picker + seed only); schedule remains on studio drafts; `content-editor-dialog.tsx` kept until full media-edit parity. Device UAT pending. **Stop before Phase B3.**

## Posting & Feed — Phase B3 (Real preview) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Composer preview Home/Reader/Growth/Notification | Matches live member surfaces (`ReaderBodyView` shared); engagement disabled | Code shipped; device UAT pending |
| 2 | EN/SW + phone/tablet toggles | Preview DTO locale switches; frame scales | Code shipped; device UAT pending |
| 3 | Preview on my phone | Copies `/preview/{token}`; staff same-church only | Code + smoke; device UAT pending |
| 4 | Link after 24h / revoke | Resolve fails; revoked fails | Code + smoke + unit expiry/revoke; device UAT pending |
| 5 | Signed-out / other church | No preview content | Unit: wrong-church forbidden; code: signed-out → auth; device UAT pending |
| 6 | `pnpm db:smoke:pastoral-preview` | `SMOKE_PASTORAL_PREVIEW_OK` | **Pass** (2026-12-03) |

Automated (2026-12-03): `pnpm typecheck` · `pnpm i18n:check` · preview token access tests (wrong church / revoke / expiry) + DTO locale parity · `pnpm db:migrate:local` (0052) · `pnpm db:smoke:pastoral-preview`. Follow-up closed: richer reader preview body, autosave preview revision bump, foundation/feed docs. Browser side-by-side preview vs live member rendering still pending. **Stop before Phase B4.**

## Posting & Feed — Phase B4 (Posts list, Planner, live edit) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Fix typo on published post via composer | Saves via `/live`; members see Edited; no new notice | Code shipped; device UAT pending |
| 2 | Widen audience on live post | 409 requires_approval; Request change → unpublish path | Code + unit tests; device UAT pending |
| 3 | Studio Posts tab filters + row actions | Drafts/Pending/Scheduled/Published/Archived; Edit/Duplicate/Schedule/Unpublish | Code shipped; device UAT pending |
| 4 | Planner week drag + keyboard Reschedule | Scheduled moves with schedule/publish perm only | Code shipped; device UAT pending |
| 5 | Version compare in composer | Diff fields before/after; restore on drafts | Code shipped; device UAT pending |
| 6 | `pnpm db:smoke:pastoral-live-edit` | `SMOKE_PASTORAL_LIVE_EDIT_OK` | **Pass** (2026-12-03) |

Automated (2026-12-03): `pnpm i18n:check` · live-edit unit tests · schedule/publish policy tests · `pnpm db:smoke:pastoral-live-edit`. Review follow-ups closed: `editedAt` only on live edit + label when after publish; no live autosave; planner drag confirms; composer audiences; Posts Preview mints `/preview` link; list `meta.nextCursor`; version restore picker. Device UAT for Posts/Planner/live Edited still pending. **Stop before Phase B5.**

## Posting & Feed — Phase B5 (Templates) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Apply each built-in from Start | Prefills type/surfaces/fields; jumps to Media | Code shipped; device UAT pending |
| 2 | Save as template → Our templates | Appears in gallery; no audience/event/venue stored | Code + unit strip test; device UAT pending |
| 3 | Studio Templates rename/archive | Rename works; archive needs publish perm | Code shipped; device UAT pending |
| 4 | Verse card export | 1080² or 1080×1350 WebP cover + alt = verse — ref | Code shipped; screenshot pending |
| 5 | `pnpm db:smoke:pastoral-templates` | `SMOKE_PASTORAL_TEMPLATES_OK` | Pass (2026-12-03) — builtins:7, stripped, verseCard |

Automated (2026-12-03): `pnpm typecheck` · `pnpm i18n:check` · template unit tests · `pnpm db:migrate:local` (0053) · `pnpm db:smoke:pastoral-templates`. Fixed composer import path to verse-card designer. Device UAT / verse-card screenshot still pending. **Stop before Phase C.**

Review gap-close (2026-12-04): composer apply maps type-specific fields + field prompts/hints; gallery aspect thumbs; verse card uses Fraunces/DM Sans; template schema omits authoring/ministry tags; template writes require `:write`; verse helpers moved to modules. Device UAT still pending.

## Posting & Feed — Phase C (Share sheet) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Copy link from card/reader | Clipboard + toast; share-events `copy_link` | Code shipped; device UAT pending |
| 2 | WhatsApp | Opens wa.me with church name + `/p` URL only | Code shipped; device UAT pending |
| 3 | Native share | `navigator.share` when available; channel `native` | Code shipped; device UAT pending |
| 4 | Signed-out `/p/:id` | Redirects to sign-in then returns | Code shipped; device UAT pending |
| 5 | Outside audience / other church | “This post isn’t available”; OG has no title/body | Code shipped; crawler check pending |
| 6 | `shareEnabled=false` | Share control hidden; API forbidden | Code shipped; device UAT pending |
| 7 | `pnpm db:smoke:pastoral-sharing` | `SMOKE_PASTORAL_SHARING_OK` | Pass (2026-12-04) |

Automated (2026-12-04): `pnpm db:migrate:local` (0054) · `i18n:check` · sharing unit tests · `db:smoke:pastoral-sharing`. Device UAT for copy/WhatsApp/native still pending. **Stop before Phase E.**

Review gap-close (2026-12-04): public `/api/v1/public/pastoral/share-og-image/:id` (no auth media); DB rate limits (`0055_pastoral_share_hardening` + channel CHECK); WhatsApp records after popup opens; `classifyShareLinkAccess` link-guard tests. Device UAT still pending.

## Posting & Feed — Phase E (Member posts) UAT

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Disabled church | No composer on Home; create API forbidden | Code shipped; device UAT pending |
| 2 | Enable + adult post | Pending → approve → feed badge “Member post”, no counts | Code shipped; device UAT pending |
| 3 | Minor / missing DOB | Blocked; missing DOB message asks church office | Unit + smoke pass; device UAT pending |
| 4 | Decline + resubmit | Author sees reason; Edit & resubmit → pending | Code shipped; device UAT pending |
| 5 | Hold links/keywords | `hold_reason` set; still in pending queue | Unit + smoke pass |
| 6 | `pnpm db:smoke:member-posts` | `SMOKE_MEMBER_POSTS_OK` | Pass (2026-12-04) |

## Meta-simple Quick Post UAT

Phone-sized (≈390×844). Staff and eligible member.

| # | Check | Expected | Status |
|---|---|---|---|
| 1 | Studio **Create** → `/admin/pastoral/quick` | Pick → Edit → Caption; not 6-step studio | Code shipped; device UAT pending |
| 2 | Edit stage | Crop aspect, rotate, brightness/contrast/warmth + presets; Next skips OK | Code shipped; device UAT pending |
| 3 | Close mid-flow | Sheet: Discard · Save as draft · Keep editing | Code shipped; device UAT pending |
| 4 | Save as draft | Draft appears in Pastoral Studio; leave Quick Post | Code shipped; device UAT pending |
| 5 | Publish / Submit | Lands in feed or approval queue; under ~45s | Code shipped; device UAT pending |
| 6 | More options → Open full studio | `/admin/pastoral/compose/new` | Code shipped; device UAT pending |
| 7 | Member Home composer | Same chrome; media-first; Discard only (no draft); submit for review | Code shipped; device UAT pending |

## Sign-off

| Role | Name | Date | Outcome |
|---|---|---|---|
| CrossLife authorised representative | | | Accept / Accept with gaps / Reject |
| Project owner | | | |
| Engineering witness | | | |

Agreed deferred gaps carried into pilot (list IDs): _______________
