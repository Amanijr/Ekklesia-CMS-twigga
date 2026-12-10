# Church CMS (app)

Runnable **Ekklesia** application (Next.js 16 + React 19 + TypeScript modular monolith on BongoCloud Twigga) — powering local church administration, the mobile-first member parish portal, Stage-1 congregation social modules (`member-home`, `member-posts`, `pastoral`, `media`), `/platform` operator console, and the `/api/v1` backbone for the broader **Ekklesia Christian platform ecosystem**.

- Product & ecosystem overview: [../README.md](../README.md) · [../docs/13-ecosystem-and-social-platform-vision.md](../docs/13-ecosystem-and-social-platform-vision.md)
- Universal agent constitution (read before editing): [../AGENTS.md](../AGENTS.md) · [../docs/AGENTS.md](../docs/AGENTS.md)
- Current stack: [../docs/02-technology-stack.md](../docs/02-technology-stack.md) · [../docs/09-adr-0005-twigga-platform.md](../docs/09-adr-0005-twigga-platform.md)
- Stage gates & pilot readiness: [docs/STAGE_GATES.md](docs/STAGE_GATES.md) · [docs/PILOT_READINESS.md](docs/PILOT_READINESS.md)
- Posting & feed implementation plan: [docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md](docs/POSTING_AND_FEED_IMPLEMENTATION_PLAN.md) · [docs/MEMBER_FEED_POST_MODEL.md](docs/MEMBER_FEED_POST_MODEL.md)

**API docs (local):** [http://127.0.0.1:3000/api/docs](http://127.0.0.1:3000/api/docs) — Swagger Try it out. Regenerate: `pnpm openapi:generate`. See [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16.4.5, React 19.3, TypeScript, Tailwind CSS 4 |
| Runtime | Node.js 22+, pnpm |
| Auth | Twigga CMS session bridge (`AUTH_PROVIDER=twigga`) |
| Database | Twigga Document DB (`DB_PROVIDER=twigga`) |
| Files | Twigga Object Storage (`STORAGE_PROVIDER=twigga`) |
| Messaging | Sendly SMS / Verify, Resend email, Briq and SMSGate adapters |
| Validation | Zod |
| i18n | `next-intl` (`en` + `sw`) |

## Setup

```bash
pnpm install
cp .env.example .env.local
# Required for Twigga server calls:
# TWIGGA_APP_SECRET=...
# TWIGGA_SERVICE_EMAIL=...
# TWIGGA_SERVICE_PASSWORD=...
# or TWIGGA_ACCESS_TOKEN=...
pnpm twigga:bootstrap   # permissions catalogue + one platform operator (no church)
pnpm check
pnpm dev
```

Auth (ADR-0005): members sign in with email **or** phone + PIN (`TWIGGA_BOOTSTRAP_PIN` or `DEV_AUTH_PIN`, default `123456`). Admins use the same PIN, then OTP (`POST /api/v1/auth/mfa/send-otp` + `/verify`). Sessions use the `ekklesia.twigga_session` cookie. Dev headers still work when `ALLOW_DEV_AUTH=1` outside production. `/api/auth/*` returns 404 while Twigga auth is active; clients use `/api/v1/auth/*`.

Optional verification fixtures:

```bash
pnpm twigga:seed
# With the app running:
BASE_URL=http://127.0.0.1:3000 pnpm twigga:verify
```

Platform login after bootstrap: `PLATFORM_BOOTSTRAP_EMAIL` (default `platform@example.test`) and the bootstrap PIN. Create churches from the platform console.

## Commands

| Script | Purpose |
|---|---|
| `pnpm check` | typecheck + i18n parity + lint + test + build |
| `pnpm i18n:check` | Verify English (`en.json`) and Swahili (`sw.json`) translation key parity |
| `pnpm openapi:generate` | Regenerate `docs/api/openapi.json` + `docs/api/ENDPOINT_MAP.md` from `/api/v1` routes |
| `pnpm twigga:bootstrap` | Permissions catalogue + one platform operator |
| `pnpm twigga:seed` | Optional Twigga verification fixtures |
| `pnpm twigga:verify` | Live login, tenancy, finance, attendance, and media checks |
| `pnpm db:smoke:openapi` | OpenAPI documentation smoke |

## Status

Core Stages **1–4**, leadership governance (**4b**), full Finance Department + Member Giving, Church & Member Onboarding (`DEC-032`), Church Configuration (`DEC-033`), and Stage-1 Parish Social (**Posting & Feed Phases A–E**) run on Twigga Document DB. Stage **5** pilot readiness: [docs/PILOT_READINESS.md](docs/PILOT_READINESS.md).

Auth: Twigga CMS sessions + optional `x-dev-*` when `ALLOW_DEV_AUTH=1` outside production.

Platform operator console (ADR-0003): path-based on the main app — local `http://localhost:3000/platform`. Overview, security findings, audit explorer, access, growth, fault response, church enter-with-reason. APIs under `/api/v1/platform/*`. Legacy `platform.*` subdomains redirect to `/platform`.

Integrations: [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md). Path aliases: [docs/API_PATH_ALIASES.md](docs/API_PATH_ALIASES.md).

Default platform bootstrap (after `twigga:bootstrap`):
- one platform operator identified by email (`PLATFORM_BOOTSTRAP_EMAIL`, default `platform@example.test`) — ids are generated, not shown in the UI
