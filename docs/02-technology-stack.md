# 02 — Technology Stack

**Status:** Current runtime stack. **Read with:** `01-system-architecture.md`, `09-adr-0005-twigga-platform.md`.

Rule: **pin exact versions** (lockfile committed). Upgrading a dependency is its own commit (`build(deps): upgrade <pkg> to <version>`), never mixed with feature work. Record chosen versions in `church-cms/package.json`.

ADR-0001 records the earlier Neon + Vercel pilot direction. ADR-0005 is the current platform decision: BongoCloud Twigga for Auth, Document DB, and Object Storage.

## 1. Stack at a glance

| Layer | Choice | Status | Notes |
| --- | --- | --- | --- |
| Language | TypeScript (strict) | Current | Same language front and back. |
| Runtime | Node.js `>=22` (`package.json#engines`) | Current | API routes run in the Node.js runtime. The Next.js app needs a Node process; Twigga Hosting is for static output. |
| Framework | Next.js 16.4.5 (App Router) | Current | Proxy/middleware is never a security boundary. |
| UI | React 19.3, Tailwind CSS 4 | Current | Mobile-first. |
| Validation | Zod 4 | Current | Request and response contracts. |
| API style | REST + JSON, versioned `/api/v1` | Current | See `03`. |
| API docs | OpenAPI generated from route handlers | Current | Swagger UI at `/api/docs`. |
| Database | Twigga Document DB | Current | Nested `churches/{churchId}/…` documents. `DB_PROVIDER` defaults to `twigga`. |
| Data access | Twigga document client + module repositories | Current | Repositories filter by server-session `churchId`. |
| Authentication | Twigga CMS session bridge | Current | Member email/phone + PIN; admin PIN + OTP MFA. PIN hashes use scrypt. Cookie: `ekklesia.twigga_session`. |
| Authorisation | Own policy layer in `access-control` | Current | Central permission checks in services. |
| File storage | Twigga Object Storage | Current | `STORAGE_PROVIDER` defaults to `twigga`. Local disk remains available with `STORAGE_PROVIDER=local`. |
| Email | Resend, with Sendly Email as fallback | Current | `RESEND_API_KEY`, `RESEND_FROM`. |
| SMS / MFA Verify | Sendly | Current | `NOTIFY_PROVIDER=sendly`. |
| SMS / WhatsApp adapters | Briq, SMSGate, stub, generic HTTP | Current | Briq remains the Tanzania production candidate for church blasts. |
| Media processing | `sharp` | Current | WebP variants and image normalisation. |
| Documents / QR | `pdf-lib`, `qrcode` | Current | Statements and check-in codes. |
| i18n | `next-intl` | Current | English and Swahili. |
| Unit tests | Node test runner | Current | `pnpm test`. |
| Lint | ESLint 9 + `eslint-config-next` | Current | |
| Dependencies | pnpm 10 | Current | |
| CI | GitHub Actions | Current | typecheck, i18n, lint, test, build. |
| Platform project | Twigga `ekklessia-cms` | Current | Auth, Document DB, storage, and hosting resources on BongoCloud. |

## 2. Dependency admission rules

Before adding ANY dependency, the commit body must answer:

1. What need does it meet that existing code cannot?
2. Is it actively maintained (recent releases, open-issue health)?
3. Size and runtime cost (important for mobile bundles and cold starts)?
4. Licence compatible (MIT/Apache-2.0/BSD preferred)?
5. Known vulnerabilities? (`pnpm audit`)

Prefer the platform and the standard library. Prefer one well-known library over three small ones. Remove unused dependencies promptly (own commit).

## 3. Twigga specifics

**Providers**

- `DB_PROVIDER=twigga` (default). `postgres` remains a named flag, but the runtime repositories persist to Document DB.
- `AUTH_PROVIDER=twigga` (default). `/api/auth/*` stays closed; sign-in uses `/api/v1/auth/*`.
- `STORAGE_PROVIDER=twigga` (default).

**Server credentials**

Server calls use `TWIGGA_APP_SECRET` plus either `TWIGGA_ACCESS_TOKEN` or `TWIGGA_SERVICE_EMAIL` and `TWIGGA_SERVICE_PASSWORD`. Never expose these to the browser.

**Tenancy**

Church-owned documents live under `churches/{churchId}/…`. Every repository filters by `Ctx.churchId`. A document from another church returns `404`.

**Endpoints**

- Auth: `https://account.bongocloud.co.tz`
- Document DB: `https://database.bongocloud.co.tz`
- Storage: `https://storage.bongocloud.co.tz`

**Hosting**

Twigga Hosting can serve static assets. The CMS API stays a Node process that calls Twigga Auth, Document DB, and Object Storage.

## 4. Authentication

Current login contract (ADR-0005, product rules from ADR-0002):

- Members: email or phone + PIN.
- Admins and platform operators: PIN, then OTP MFA.
- Active church is stored on the server session.
- PIN values are hashed with scrypt before they are stored on credential documents.
- Twigga auth signups stay disabled so only CMS-provisioned users enroll.

## 5. Environment variables (names only)

```
APP_URL
ALLOW_DEV_AUTH                 # "0" in deployed environments

DB_PROVIDER                    # twigga (default) | postgres
AUTH_PROVIDER                  # twigga (default) | better-auth
STORAGE_PROVIDER               # twigga (default) | local

TWIGGA_PROJECT_ID
TWIGGA_APP_ID
TWIGGA_AUTH_ID
TWIGGA_DATABASE_ID
TWIGGA_BUCKET_ID
TWIGGA_SITE_ID
TWIGGA_APP_SECRET
TWIGGA_ACCESS_TOKEN            # or service email + password
TWIGGA_SERVICE_EMAIL
TWIGGA_SERVICE_PASSWORD
TWIGGA_AUTH_ENDPOINT
TWIGGA_DATABASE_ENDPOINT
TWIGGA_STORAGE_ENDPOINT

NOTIFY_PROVIDER                # stub | smsgate | sendly | briq | http
SENDLY_API_KEY
SENDLY_WEBHOOK_SECRET
RESEND_API_KEY
RESEND_FROM
RESEND_WEBHOOK_SECRET
BRIQ_API_KEY
SMSGATE_USERNAME
SMSGATE_PASSWORD
```

Rules: validated at startup by `platform/config`; documented in `church-cms/.env.example` with **fake values only**; stored per environment; never exposed to the browser unless prefixed `NEXT_PUBLIC_` and genuinely public.

## 6. Local commands

Run inside `church-cms/`:

1. `pnpm install`
2. `cp .env.example .env.local`
3. `pnpm twigga:bootstrap`
4. `pnpm twigga:seed` (optional fixtures)
5. `pnpm dev`
6. `pnpm check`

## 7. Upgrade policy

- Security patches: as soon as possible, own commit.
- Minor/patch updates: weekly batch by the bot, **one dependency per commit**.
- Major updates (Next.js, React, Node, Twigga client): planned task, read the migration guide, commit in small steps, deploy first to a preview.
