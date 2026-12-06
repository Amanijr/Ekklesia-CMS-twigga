# Leadership reporting & approvals

Aligns with `14_LEADERSHIP_REPORT_CATALOGUE.md`, DEC-013, DEC-033.

## Coverage

| Area | What |
|---|---|
| Approvals inbox | Expenses + church-wide announcements decide-in-place; SoD (requester ≠ approver); queues strip deep-links membership / joins / appointments / corrections / absences |
| Expense pay ≠ approve | Approve leaves status `approved` only; `POST /expenses/{id}/pay` (needs `disbursements:pay`) posts journal. Payer ≠ approver. |
| Silent partnerships | Confidential between partner + CFS (`partnerships:confidential_*`). Ministry leaders: aggregates only when ≥N partners (default 3). FO has no automatic access. |
| Appointment **requests** | Nominate → SP decide → creates Appointment |
| Meeting **minutes** | Draft/publish minutes (church or unit-scoped) |
| Budgets | Draft → submit → `budgets:approve` (SoD); monthly / quarterly / yearly + lines |
| Cashbook | FA transfers (`transfers:write`); statement reconciliation (`reconciliations:write`) |
| Finance CSV pack | Offerings / expenses / journals / pledges / trial balance via `POST /exports` |
| Money flow | Income vs expenses, funds, disbursements |
| Attendance overview | Day aggregates + sessions (`R-SP-02`); dedicated demography UI (Men/Women/Children + Visitors overlay); finalize upserts day aggregates |
| Attendance CSV export | Flattened `service_date,men,women,children,visitors,total` (+ `breakdown_json`); visitors are of-which |
| Follow-up bands | `R-SP-03` / `R-UNIT-04` — consistent / irregular / missing |
| Unit packs | `R-UNIT-01` roster, `R-UNIT-03` sessions, `R-UNIT-04` engagement |
| Trial balance | `R-FIN-01` from posted journals (`from`/`to` required) |
| Finance makeup | **Financial accounts** (bank/cash/momo) are distinct from CoA and always link to an **asset** ledger account; income/expense **categories** map to CoA (+ optional fund). Overview `/finance/overview` uses posted `journal_lines`. |
| Income verification | Offerings flow **recorded → verified → posted** (reject from recorded). Recorder ≠ verifier (`offerings:verify`). Optional `personId` tithe attribution; identity redacted unless `people:read_restricted`. Member Giving shows own verified/posted gifts only. |
| Custom reports | Saved catalogue views (`/saved-reports`) — not free-form SQL |
| QR / absence | Issue QR on open session (admin UI + `POST …/qr`); public page `/check-in?token=` → `POST /attendance/check-ins`; `/absence-notices` |
| Member progress | `GET /attendance/me` calendar + band + suggestedNudge |
| Family attendance | `GET /attendance/family` (household day status full/partial/absent/notice) |
| Leadership stats API | `GET /attendance/stats/leadership` (same bands as R-SP-03) |
| Delegations | SP temporary grants |

## Still deferred

| Area | Notes |
|---|---|
| Free-form report designer | Out of MVP — use saved catalogue views |
| R-ADM-02/04/05, R-CHILD-*, R-ME-* | Broader admin/member packs |
| Attendance correction UI | APIs done (`/attendance/correction-requests`); portal UI TBD |
| Projects admin API | **Done** — `/projects`, assignments, contributions, member interest + decision |
| Pledge applications | **Done** — link posted journal; unpaid list |
| WhatsApp template cold outreach | Separate |

## Key APIs

- `GET /reports` · `GET /reports/{id}`
- `POST/GET /saved-reports` · `POST /saved-reports/{id}/run`
- `POST/GET /budgets` · `POST/GET /appointment-requests` · `POST/GET /meeting-minutes`
- `POST /expenses` · submit · `POST /expenses/{id}/pay` (`/post` alias) · `/approval-requests`
- `POST /announcements` (audiences) · `POST /announcements/{id}/submit` · publish (unit or `publish_direct`)
- `POST /offerings` · `POST /offerings/{id}/verify` · `POST /offerings/{id}/reject` · `POST /offerings/{id}/post` (after verified; instant `post:true` disabled)
- `GET /offerings/summary?serviceDate=` · `GET /member/giving/gifts` (self attributed gifts)
- `GET/POST /finance-categories` · `PATCH /finance-categories/{id}` · `GET/POST /financial-accounts` · `PATCH /financial-accounts/{id}`
- `GET /finance/overview` · `POST /finance/seed-makeup` (opt-in shells; no journal balances)
- `POST /attendance-sessions/{id}/qr` · `POST /attendance/check-ins` · `/absence-notices`
