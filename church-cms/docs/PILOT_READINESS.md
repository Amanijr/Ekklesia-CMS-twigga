# Stage 5 — Pilot readiness

**Status:** In progress (engineering scaffolding)  
**Gate:** Authorised CrossLife representatives accept the pilot against agreed criteria (`docs/cms-cursor-kit/agent-plan.md` Stage 5).  
**Auth:** [ADR-0005](../../docs/09-adr-0005-twigga-platform.md) Twigga CMS sessions. Member email/phone + PIN; admin PIN + OTP MFA. Remaining: UAT sign-off, training, PDPA.

## Checklist

| Area | Artifact / command | Status |
|---|---|---|
| Twigga bootstrap | `pnpm twigga:bootstrap` | Permissions catalogue + platform operator |
| Verification fixtures | `pnpm twigga:seed` | Optional fake fixtures |
| Live verification | `BASE_URL=http://127.0.0.1:3000 pnpm twigga:verify` | Login, tenancy, finance, attendance, and media checks |
| Bilingual i18n parity | `pnpm i18n:check` (`en.json` + `sw.json`) | Pass |
| OpenAPI & endpoint map | `pnpm openapi:generate` → `docs/api/ENDPOINT_MAP.md` | Regenerate when routes change |
| Tenant isolation | church paths `churches/{churchId}/…` + cross-tenant tests | Enforced in repositories; other-tenant reads return `404` |
| UAT script | [UAT_CHECKLIST.md](./UAT_CHECKLIST.md) | Updated through finance, attendance, onboarding & feed slices |
| Auth & onboarding | ADR-0005 Twigga CMS sessions + `DEC-032` (`/register`, `/register-church`) | **Implemented** — member PIN (email/phone); admin PIN + OTP MFA; reviewed tenant provisioning |
| Stage-1 parish social & ecosystem seam | `DEC-035` · [Posting & Feed Plan](./POSTING_AND_FEED_IMPLEMENTATION_PLAN.md) · [`13-ecosystem-and-social-platform-vision.md`](../../docs/13-ecosystem-and-social-platform-vision.md) | **Implemented** through Phase E (`UnifiedPost`, `member-posts`, studio, media variants, fullscreen viewer & comment modal) |
| Platform operator console | ADR-0003 · path `/platform` | **Implemented** — overview, applications, churches, security, audit, access, growth, monitoring, integrations, support, fault |
| Training / support | TBD with CrossLife admin | Not started |
| Defect triage process | Use GitHub/issue tracker during UAT | Not started |
| Legal / PDPA pre-launch | Lawyer confirm Tanzania PDPA obligations (`04-security` §5) | Owner |

## Commands

```bash
pnpm twigga:bootstrap
pnpm twigga:seed
BASE_URL=http://127.0.0.1:3000 pnpm twigga:verify
pnpm check
```

## What is *not* Stage 5 scope

- Seeding real CrossLife people/finance into production (DEC-023 / DEC-027 — fixtures/mock only).
- TOTP authenticator apps / passwordless OTP-only login (PIN remains first factor).
- Deferred MVP gaps (free-form report designer, expenses/budgets UI polish, i18n, family views/nudges UI, WhatsApp cold templates, etc.) — track in UAT as gaps.

## Exit

Stage 5 is **Done** when:

1. ADR-0005 login works without `x-dev-*` in the pilot environment.
2. `pnpm twigga:verify` passes against the pilot Twigga project.
3. CrossLife authorised reps sign the UAT checklist (or an agreed subset for a phased pilot).
