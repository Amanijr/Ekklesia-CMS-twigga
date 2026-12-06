# Ekklesia visual direction

**Status:** Active (2026-11-27)  
**Member Side goal image (canonical):** [visual-reference-member-side.jpg](./visual-reference-member-side.jpg)  
**Post detail / comments modal:** [visual-reference-post-detail.png](./visual-reference-post-detail.png) — Instagram-style; opens from the comment button. Wide: media left + comments right. Phone: media on top, comments panel extends at the bottom.  
**Older dashboard mockup (not Member Side):** [visual-reference-dashboard-mockup.jpg](./visual-reference-dashboard-mockup.jpg)  
**Structural template:** `/Users/aamani/Desktop/Fundflow/frontend` (FundFlow)  
**Brand rules:** master UI/UX brief (white/ivory · charcoal · champagne gold)  
**RentFlow:** banned — do not use as reference

## North star — Member Side

Whenever anyone asks for the **visual reference** for member UI, use **`visual-reference-member-side.jpg`** only.

That sheet is the composition source of truth for:

- Auth (Welcome Back)
- Home (greeting, featured service, circular quick actions, announcements, bottom nav)
- My Church (cover + overlapping logo, Active Member pill, About / Services / Ministries / Contact)
- Ministries & Groups
- Events
- Profile & settings

**Logo override:** ship the real Ekklesia fish+cross assets in-repo — do not recreate the alternate mark drawn in the mockup JPG.

Mockup numbers and sample copy are composition reference only — bind live `/api/v1/member/*` (calm empties when empty).

**Social foundation on member home:** announcements remain a parish presence strip under quick actions — not a social-network feed.

## Admin / older dashboard mockup

`visual-reference-dashboard-mockup.jpg` stays available for historical Home/admin composition notes. It is **not** the Member Side visual reference going forward.

## FundFlow pattern inventory → `_ekklesia`

| FundFlow | Map to church-cms | Take / leave |
|---|---|---|
| `components/layout/app-shell.tsx` | `AdminShell` / `MemberShell` | Take: skip-link → sidebar → header → main → content |
| `sidebar.tsx` + collapse store | `shell/sidebar.tsx` | Take: sticky rail, collapse; **recolour** charcoal |
| `sidebar-nav.tsx` / soft active chip | `NavLink` sidebar variant | Take: soft active pill behaviour; **gold gradient** on dark |
| `page-header.tsx` / `section-header.tsx` | `ui/page-header.tsx` | Take: page rhythm |
| `ui/*` (button, card, badge, dialog…) | `ui/*` | Improve in place; one primary CTA per row |
| `charts/metric-card.tsx` | `ui/metric.tsx` | Take: bordered KPI; tint with supporting softs |
| `dashboard/widgets/quick-action-card.tsx` | Member home quick actions | Take: verb-first tiles → prefer circular gold icons per member sheet |
| `home/task-home.tsx` | Member home composition | Take: hero → actions → secondary panels |
| `globals.css` token contract | `_ekklesia/tokens.css` | Take shape; **Ekklesia palette** |
| Cyan / Inter / white sidebar | — | **Leave** |

## Dual logo

| Asset | Use |
|---|---|
| `ekklesia-mark.png` (squircle) | Favicon, PWA, archive |
| `ekklesia-mark-chrome.png` | Sidebar/header on dark chrome (`BrandMark variant="chrome"`) |

Do not redesign fish+cross geometry.

## Flagship scope

0. **Auth:** worship hero + ivory form; gold Sign In; Google secondary  
1. Admin shell (charcoal + gold active)  
2. Admin dashboard (hero, tinted metrics, attendance, events)  
3. Member surfaces per **visual-reference-member-side.jpg** (Home → My Church → Ministries → Events → Profile)

List pages inherit shell tokens; deep restyle later.

## Anti-patterns

- Gold everywhere; fake KPIs/charts; FundFlow cyan/navy; RentFlow patterns; redesigning the fish; heavy glassmorphism  
- Using the old dashboard mockup as Member Side truth  
- Copying the mockup’s alternate logo instead of in-repo BrandMark
