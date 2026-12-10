# Giving & Member Side integration — Phase 0 assessment

Master prompt: complete financial giving across Finance Department + Member Side.  
**Principle:** Finance is source of truth for official records; members view published records, may privately self-note anonymous gifts, request silent partnerships, confirm payments, and generate statements.

This document is the Phase 0 audit. No schema/UI work until a phase is authorized.

---

## 1. Stack (reuse as-is)

| Layer | Existing |
|---|---|
| App | Next.js App Router, React 19, `next-intl` |
| API | `/api/v1/*` + `withApiHandler` + church-scoped `Ctx` |
| Money | Integer **minor units** + currency enum; no floats |
| Ledger | Double-entry `journals` / `journal_lines`; post/reverse only |
| Auth | Twigga CMS session → `organisation_users.personId` → permissions |
| Modules | `finance`, `partnerships`, `governance`, `exports`, `media`, messaging |
| Admin UI | `/admin/finance/*` |
| Member UI | `/giving` (+ shell drawer/desktop; **not** bottom nav; **not** on Home) |

FD Phases 1–9 already shipped (`0034`–`0039`, approval caps). Do **not** rebuild the ledger.

---

## 2. Three giving concepts — map to existing code

### 2.1 Anonymous Sunday offerings (collective)

| Prompt concept | Existing | Gap |
|---|---|---|
| Collective collection | `offerings` with `person_id` null; day summary `GET /offerings/summary` | No first-class “collection envelope” (service, counters, multi-bag). Treat **one offering row (or several)** as the collection; extend only if product needs counting officers as first-class fields |
| Verify → post | `recorded → verified → posted` + journal | Done |
| Never attribute to members | Null `person_id`; exports omit `person_id` | Done |
| Member private self-record | `member_private_offering_notes` | **Done** — never writes `offerings` / journals |

### 2.2 Finance-published tithes (identified)

| Prompt concept | Existing | Gap |
|---|---|---|
| Tithe as identified gift | Same `offerings` + category `TITHE` + `person_id` | No separate `tithes` table — **keep offerings** |
| Verify / post / privacy | SoD verify; `people:read_restricted` for `personId` | Done |
| Member view | `GET /api/v1/member/giving/gifts` (verified\|posted, self only) | Done (read-only) |
| Notify on publish | best-effort SMS on verify | **Done** |
| Correction request | `member_financial_queries` + FO queue | **Done** |
| Receipt PDF | member statements PDF | **Done** (period statement; single-receipt deferred) |

### 2.3 Silent ministry partnerships

| Prompt concept | Existing | Gap |
|---|---|---|
| Request / approve / reject | `ministry_partnerships` + decide API | Done |
| Frequencies | daily…custom | Done |
| States | pending\|active\|paused\|ended\|rejected | Mostly; deepen pause/resume/cancel + change requests |
| Confidentiality + ≥N aggregates | `partnerships:confidential_*`; threshold settings | Done (backend) |
| Due-item schedule | `partnership_due_items` + generator | **Done** |
| Member/Finance payment | `partnership_contributions` pending→verified→journal | Done; due open/partial/paid from verified sums |
| Verify → ledger | post on verify + `journal_id` | **Done** |
| Reminders | — | Deferred |

---

## 3. Member Side — current vs target IA

**Current:** tabbed `/giving` — Overview · Sunday · Tithes · Partnerships · Contributions · Statements.  
**Home:** no finance cards (keep that). Bottom nav matches visual reference (no Giving); Giving lives in desktop top nav + drawer — acceptable; do not stuff Home.

| Target section | Status |
|---|---|
| Overview | Done (metrics + jumps + how-to-pay) |
| Sunday Offerings (private notes) | Done |
| Tithes | Done (official tithes tab) |
| Ministry Partnerships | Done |
| My Contributions | Done (pledges + other official gifts) |
| Statements & Receipts | Done (preview + PDF + history) |

**Security fix:** `listUnpaidPledges` person-scopes members without write/follow-up/reports — **Done**.

**Member codes:** `memberships.member_code` (`MEM-######`) — **Done**.

---

## 4. Permissions — map prompt capabilities → existing codes

Do **not** invent dotted `financial.*` codes. Map to catalogue:

| Capability | Existing / plan |
|---|---|
| Offerings record/verify | `offerings:write`, `offerings:verify`, `offerings:read` |
| Tithe view (member) | Person-scoped API (no new perm) |
| Partnerships confidential | `partnerships:confidential_read`, `approve`, `write`, `payment_*`, `aggregate_read` |
| Statements (member) | Self-scoped API + audit |
| Queries / corrections | Prefer reuse governance-style queue + new subject; or `member_financial_queries` + FO `offerings:write` / confidential perms |
| Private self-notes | Self-only CRUD; no finance perm |

Rematrix when adding any new codes.

---

## 5. Cross-cutting gaps

| Area | Status |
|---|---|
| PDF statements | Done (pdf-lib member statements); exports remain CSV for FO |
| Giving notifications | Tithe publish + query resolve/reject SMS (best-effort) |
| Evidence uploads | Media is image-only; contributions use text `reference` only |
| Audit | `writeAudit` already used on finance/partnership mutations |
| Tenant isolation | App-level `church_id` on finance tables; keep that pattern |

---

## 6. Recommended reuse (do not duplicate)

- **Official income** → `offerings` + journals (anonymous vs identified via `person_id`)  
- **Partnerships** → extend `ministry_partnerships` / `partnership_contributions`  
- **Pledges** → keep; fix member scoping  
- **Approvals** → existing approval requests where dual-control needed  
- **Exports** → CSV for FO; PDF is member-statement-specific  
- **Private Sunday notes** → **new** private table (never ledger)

---

## 7. Phased delivery (authorize one at a time)

| Phase | Scope | Exit criteria |
|---|---|---|
| **0** | This audit | Plan agreed |
| **1** | Schema/perms: private notes table; partnership due items; financial queries skeleton; `memberships.member_code`; fix unpaid-pledge scoping | **Done** — `0040_giving_member_foundation`; see §10 |
| **2** | Anonymous collection UX polish (if needed) + **member private Sunday self-records** | **Done** — `/member/giving/private-notes`; Giving panel; never GL |
| **3** | Tithe member hub + notify on verify/post + correction query entry | **Done** — tithe/other split; SMS on verify; `/member/giving/queries` |
| **4** | Due-item generation, pause/resume/cancel/change requests, confidentiality tests | **Done** — schedule on approve; pause/end cancels future dues; ≥N tests |
| **5** | Payment paths + verify→journal + allocations/partials | **Done** — see § Phase 5 notes |
| **6** | Member Giving tabs/IA; keep Home clean | **Done** — see § Phase 6 notes |
| **7** | Statements: period select, calc rules, PDF, history, 2026 range test | **Done** — see § Phase 7 notes |
| **8** | Member queries + Finance resolution queue + notify | **Done** — see § Phase 8 notes |
| **9** | Reports, privacy/tenant tests, smoke, docs | **Done** — see § Phase 9 notes |

Deferred / out of scope unless authorized: payment gateways, AP/AR, FX conversion, WhatsApp cold templates.

---

## 8. Invariants (carry into every phase)

1. Collective offerings never become member-attributed or statement lines.  
2. Private self-records never create offerings, journals, or FO-visible identified gifts.  
3. Commitments / due items ≠ income; only verified+posted contributions count.  
4. Partnership identities/amounts never to ministry leaders; aggregates only at ≥N.  
5. Member identity for gifts/statements/queries from **session**, never client-supplied person id.  
6. Integer minor units; balanced journals; soft history (reverse, don’t delete).  

---

## 9. Immediate follow-ups when Phase 1 is authorized

1. Migration: `member_private_offering_notes` (+ RLS/app filters).  
2. Migration: `partnership_due_items` (+ unique natural key for idempotency).  
3. Fix `listUnpaidPledges` / member API person filter.  
4. Optional: `people.member_code` unique per church.  
5. Stub `member_financial_queries` table + statuses (wire UI in Phase 8).  

---

## 10. Phase 1 delivery notes

| Artifact | Detail |
|---|---|
| Migration | `drizzle/0040_giving_member_foundation.sql` |
| Private notes | `member_private_offering_notes` (module `giving`) — CRUD in Phase 2 |
| Due items | `partnership_due_items` + `partnership_contributions.due_item_id` — generator in Phase 4 |
| Queries | `member_financial_queries` — workflow UI in Phase 8 |
| Member codes | `memberships.member_code` via `CODE_NAMESPACES.member` (`MEM-######`); `ensureMembershipMemberCode` for legacy rows |
| Privacy fix | `listUnpaidPledges` person-scopes when actor lacks `pledges:write` / `pledges:follow_up` / `finance_reports:read` |

```bash
pnpm twigga:bootstrap
pnpm twigga:seed
```

### Phase 2 notes

- Member CRUD: `GET/POST /api/v1/member/giving/private-notes`, `PATCH/DELETE …/private-notes/[id]`
- Self-only via `ctx.actor.personId`; soft-delete; audit `giving.private_note.*`
- Response includes `kind: "private_personal_record"` — never written to `offerings` / journals
- UI: `/giving` → “Sunday offerings (personal notes)” with clear disclaimer
- Collective anonymous offerings remain Finance `offerings` with `person_id` null (unchanged)

### Phase 4 notes

- Approve → idempotent `partnership_due_items` for ~12 months (`period_key` unique)
- `GET/POST /partnerships/{id}/due-items` · `POST /partnerships/{id}/status` (`active|paused|ended`)
- Pause/end cancels open future dues; resume regenerates
- Commitments remain non-income; payment verify→journal is Phase 5
- Aggregate privacy tests: exact totals hidden below threshold (unless confidential)

### Phase 5 notes

- `POST …/contributions/{id}/decide` verify → resolve income (PARTNERSHIP→DONATION category) + deposit FA by payment method → balanced Dr/Cr journal (`PTR-…`) → `journal_id` + `verified`
- Optional body: `incomeAccountId`, `depositAccountId`, `dueItemId`
- After verify: allocate to explicit/existing/earliest open|partial due; refresh status from verified sums (`open`/`partial`/`paid`); overage marks `paid` (no silent second due)
- Reject requires `reason`; still no income without verify+post
- Seed: finance makeup includes income category `PARTNERSHIP`

### Phase 6 notes

- `/giving` tabs: Overview · Sunday · Tithes · Partnerships · Contributions · Statements (`?tab=` deep-link)
- Home stays clean (no finance cards / Giving not in bottom nav); church care hub shortcut `giving` → `/giving`
- Statements tab is placeholder until Phase 7 PDF/period select

### Phase 7 notes

- Migration `0041_member_giving_statements` — snapshot history (self-only)
- Calc: verified|posted attributed offerings + verified partnership payments in period; private notes / pledges / pending excluded; totals per currency (no FX); max span 366 days
- APIs: `GET …/statements/preview`, `GET|POST …/statements`, `GET …/statements/{id}`, `GET …/statements/{id}/pdf`
- UI: Statements tab — period select, preview, generate PDF (`pdf-lib`), history re-download
- Tests: 2026 calendar year span + line filter + PDF header

### Phase 8 notes

- Member: Overview shows query history; create still via gift “Report an issue” (no edits to official rows)
- Finance: `/admin/finance/giving-queries` queue — review / resolve / reject / close / reopen
- APIs: `GET /api/v1/finance/giving-queries`, `POST …/giving-queries/{id}/decide`
- Auth: `offerings:write|verify`, `finance_reports:read`, or `partnerships:confidential_read`
- Notify: best-effort SMS on resolve/reject (no amounts / no free-text in SMS)

### Phase 9 notes

- Exports: `finance_partnership_contributions` (no `person_id`), `finance_giving_queries`
- Privacy tests: `giving-privacy.test.ts` + existing pledge/aggregate/statement suites
- Verify: `pnpm twigga:seed` then `pnpm twigga:verify` against a running app
- UAT: checklist row **14g** Giving & Member Side

### Phase 3 notes

- Member gifts include `categoryCode` / `isTithe` (`TITHE`); UI splits Tithes vs other official gifts
- `GET /member/giving/gifts?kind=tithe|other|all`
- Verify of attributed offering → best-effort `tithePublishedSms` (no amounts in SMS)
- Correction entry: `POST /member/giving/queries` (open case only; Finance resolve = Phase 8)
