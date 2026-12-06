# Church CMS (app)

Runnable **Ekklesia** application (Next.js 16 + React 19 + TypeScript + Drizzle modular monolith) — powering local church administration, the mobile-first member parish portal, Stage-1 congregation social modules (`member-home`, `member-posts`, `pastoral`, `media`), `/platform` operator console, and the `/api/v1` backbone for the broader **Ekklesia Christian platform ecosystem**.

- Product & ecosystem overview: [../README.md](../README.md) · [../docs/13-ecosystem-and-social-platform-vision.md](../docs/13-ecosystem-and-social-platform-vision.md)
- Universal agent constitution (read before editing): [../AGENTS.md](../AGENTS.md) · [../docs/AGENTS.md](../docs/AGENTS.md)
- Stage gates & pilot readiness: [docs/STAGE_GATES.md](docs/STAGE_GATES.md) · [docs/PILOT_READINESS.md](docs/PILOT_READINESS.md)
- Posting & feed implementation plan: [docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md](docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md) · [docs/MEMBER_FEED_POST_MODEL.md](docs/MEMBER_FEED_POST_MODEL.md)

**API docs (local):** [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs) — Swagger Try it out. Regenerate: `pnpm openapi:generate`. See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

## Setup

```bash
pnpm install
cp .env.example .env.local
# Local Postgres example:
# DATABASE_URL=postgresql://postgres@127.0.0.1:5432/church_cms
# DATABASE_URL_UNPOOLED=postgresql://postgres@127.0.0.1:5432/church_cms
# BETTER_AUTH_SECRET=$(openssl rand -base64 32)
pnpm db:migrate:local   # local Postgres via psql
pnpm db:bootstrap:platform   # permissions catalogue + one platform operator (no church)
pnpm check
pnpm dev
```

Neon: use `pnpm db:migrate` with the **unpooled** URL (drizzle-kit Neon driver).

Auth (ADR-0002 Better Auth): set `BETTER_AUTH_SECRET` (≥32 chars). Members: email **or** phone + PIN (`DEV_AUTH_PIN`, default `123456`). Admins: same PIN then OTP (`POST /auth/mfa/send-otp` + `/verify`). Dev headers still work when `ALLOW_DEV_AUTH=1` (non-prod).

Clean start (wipe all rows, keep schema/migrations, re-bootstrap platform only):

```bash
CONFIRM=WIPE pnpm db:wipe-data
pnpm db:bootstrap:platform
# or: pnpm db:reset:platform
```

Platform login after bootstrap: `platform@example.test` / `DEV_AUTH_PIN` (default `123456`). Create churches from the platform console — do not rely on CrossLife seed unless you opt into smoke fixtures.

## Commands

| Script | Purpose |
|---|---|
| `pnpm check` | typecheck + lint + test + build |
| `pnpm i18n:check` | Verify English (`en.json`) and Swahili (`sw.json`) translation key parity |
| `pnpm openapi:generate` | Regenerate `docs/api/openapi.json` + `docs/api/ENDPOINT_MAP.md` from `/api/v1` routes |
| `pnpm db:migrate:local` | Apply SQL migrations (`0000`–`0059`, 60 migrations) with `psql` |
| `pnpm db:bootstrap:platform` | Permissions catalogue + one platform operator (no church) |
| `pnpm db:wipe-data` | Truncate all public data (`CONFIRM=WIPE`; local host only) |
| `pnpm db:reset:platform` | Wipe + bootstrap platform |
| `pnpm db:seed:dev` | Optional: CrossLife-dev fake church/admin for smokes |
| `pnpm db:seed:auth` | Optional: Better Auth credentials for seed fixtures |
| `pnpm db:seed:venues` | Optional: seed church venues |
| `pnpm db:smoke` | DB smoke: person → membership → household |
| `pnpm db:smoke:stage3` / `stage4` / `imports` | Core stage & import DB smokes |
| `pnpm db:smoke:attendance-sunday` | Sunday flow: open → upsert/batch → finalize → reopen → correction (optional `BASE_URL` HTTP) |
| `pnpm db:smoke:finance-department` | Finance department journal/SoD smoke |
| `pnpm db:smoke:giving-member` | Giving member: private notes, partnership verify, statements, queries |
| `pnpm db:smoke:project-fundraising` | Fundraising project commitments, contributions, media & disposition smoke |
| `pnpm db:smoke:feed-engagement` | Stage-1 parish feed reactions, comments, bookmarks & visibility smoke |
| `pnpm db:smoke:member-posts` | Moderated member UGC, hold rules, reactions, comments & reports smoke |
| `pnpm db:smoke:pastoral-composer` / `pastoral-media` / `pastoral-preview` / `pastoral-sharing` | Pastoral studio, media variants, 24h phone preview & `/p/{id}` share smokes |
| `pnpm db:smoke:platform-ops` | `/platform` operator onboarding, health, audit & support smoke |
| `pnpm db:smoke:auth-login` | HTTP login + `/auth/me` (needs `pnpm dev`) |
| `pnpm db:rehearse` | Stage 5: fresh DB migrate + dump/restore |
| `pnpm pilot:ops-check` | Stage 5: env/migrations/RLS/(optional) health |

## Status

Core Stages **1–4**, leadership governance (**4b**), full Finance Department + Member Giving, Church & Member Onboarding (`DEC-032`), Church Configuration (`DEC-033`), and Stage-1 Parish Social (**Posting & Feed Phases A–E**) are implemented through migration `0059` (60 SQL migrations; see `docs/STAGE_GATES.md`). Stage **5** pilot readiness: [docs/PILOT_READINESS.md](docs/PILOT_READINESS.md).

Auth: Better Auth sessions + optional `x-dev-*` when `ALLOW_DEV_AUTH=1`.

Platform operator console (ADR-0003): path-based on the main app — local `http://localhost:3000/platform`. Overview, security findings, audit explorer, access, growth, fault response, church enter-with-reason. APIs under `/api/v1/platform/*`. Legacy `platform.*` subdomains redirect to `/platform`.

Integrations: [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md). Path aliases: [docs/API_PATH_ALIASES.md](docs/API_PATH_ALIASES.md).

Default platform bootstrap (after `db:bootstrap:platform`):
- one platform operator identified by email (`PLATFORM_BOOTSTRAP_EMAIL`, default `platform@example.test`) — ids are generated, not shown in the UI

Optional smoke fixture IDs (`pnpm db:seed:dev` + `db:seed:auth`, fake / DEC-023):
- church `11111111-1111-1111-1111-111111111111`
- admin `cccccccc-…0001` / `dddddddd-…0001` (`church_administrator`)
- member `cccccccc-…0002` / `dddddddd-…0002` (`member`)
- finance `cccccccc-…0003` / `dddddddd-…0003` (`finance_officer`)
