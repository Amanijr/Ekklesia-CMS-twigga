# 08 — Delivery and Observability

**Status:** Accepted. **Read with:** `02`, `04`, `06`. How code travels safely from a laptop to church members, and how we know it is healthy.

## 1. Environments

| Environment | Hosting | Database | Data |
| --- | --- | --- | --- |
| Local | developer machine, Node.js 22 | Twigga Document DB for project `ekklessia-cms`, fake fixtures | fake/seeded data only |
| Preview | Node host preview per PR | Twigga Document DB, separate credentials | fake data only; not publicly guessable |
| Production | Node host (`next start`) | Twigga Document DB | real data |

Rules: separate secrets per environment; no production data in preview/local without anonymisation; previews require access protection because they run real code. Twigga Hosting can serve static assets. The CMS API stays a Node process.

## 2. Continuous integration (GitHub Actions)

Runs on every pull request and on `master`:

1. Install with lockfile (`pnpm install --frozen-lockfile`)
2. `pnpm typecheck`
3. `pnpm lint` (includes module-boundary rules)
4. `pnpm i18n:check`
5. `pnpm lint`
6. `pnpm test` (Node test runner)
7. `pnpm build`

Branch protection (when available): required checks + at least one human review + no direct pushes to `master` or `staging` (PRs only; Release PRs from release-please cut versions). Feature PRs **squash and merge into `staging`** after Preview URL testing, then promote `staging` → `master` (`docs/06-git-discipline.md` §7).

## 3. Continuous delivery

- Squash-merge to `staging` → staging/preview deploy for integration testing.
- Promote `staging` → `master` (production) → the Node host builds and starts the app after checks pass.
- Every PR gets a preview deployment. Preview credentials must not point at production church data.
- **Product versions (SemVer):** [release-please](https://github.com/googleapis/release-please) opens a Release PR from Conventional Commits; merging that PR tags `vX.Y.Z`, updates `church-cms/package.json` + `CHANGELOG.md`, and publishes a GitHub Release. Rules: `10-release-versioning.md`. Deploy ≠ version tag.
- **Rollback:** redeploy the previous known-good build. Document shape changes are **rolled forward** (fix-forward), and new fields stay readable by the previous release until that release is gone.
- Feature flags (simple config or DB-backed) for risky or unfinished features so code can ship dark.
- Deploy at low-usage times for risky changes; avoid deploys right before major church events (Sunday services, conferences).

## 4. Document shape changes

1. Change document fields in the module repository and mappers. Keep new fields optional until existing documents have been backfilled.
2. Backfills run as an explicit script or operator step. **Never** rewrite tenant documents from request handlers or on every cold start.
3. **Expand → migrate → contract:**
   - *Expand:* add new optional fields or collections that the running code can ignore. Deploy.
   - *Migrate:* backfill data in small batches.
   - *Contract:* remove old fields only after no running code uses them. Separate commit, separate deploy.
4. Destructive changes (drop a collection, change a field meaning) need an ADR note and a verified backup/restore point.
5. New tenant collections **must** live under `churches/{churchId}/…`, carry `churchId`, and include a cross-tenant test.
6. Rehearse shape changes against fake fixtures (`pnpm twigga:seed`, `pnpm twigga:verify`) before production.

## 5. Release checklist

Use before merging a **release-please Release PR** (and for any human-approved hot ship):

- [ ] CI green; preview verified on a **phone-sized viewport** and a slow-network profile
- [ ] Release PR notes match what actually shipped (Conventional Commits / override if needed)
- [ ] `church-cms/package.json` version and proposed tag `vX.Y.Z` agree
- [ ] Document shape changes reviewed and backward compatible
- [ ] New env vars added to the host for every environment
- [ ] OpenAPI updated; breaking changes avoided or versioned (`/api/v1` vs app SemVer — see `10`)
- [ ] Monitoring/alerts cover the new feature; error tracker can tag by release
- [ ] Rollback plan known
- [ ] Churches informed of visible changes (short notes in Swahili and English when relevant)

## 6. Observability — what we watch

**Logs** (structured request outcomes): timestamp, level, `requestId`, `churchId`, `actorId`, route, method, status, duration, error `code`. **No personal data** (see `04`). Log at boundaries; one meaningful line per request outcome.

**Errors:** error tracking (Sentry or equivalent) with personal data scrubbed, tagged by release, environment, route and church id. Alert on new error types and spikes.

**Metrics and health:**
- Uptime check on `GET /api/v1/health` (public, returns only status and version; includes a cheap database check on a separate `/health/ready`).
- API latency (p50/p95), error rates by route, auth failures, rate-limit hits.
- Twigga dashboards: Document DB usage, Auth failures, and Object Storage growth.
- Host metrics: request duration, bandwidth, build status; Web Vitals (focus on mobile).
- Business signals: logins per day per church, registrations created, notifications sent/failed, background-job success rate.

**Audit vs logs:** audit records are a product feature (who did what, kept in the database, queryable by church admins with permission). Operational logs are for engineers and may be dropped on a retention schedule.

## 7. Alerting and on-call (pilot-sized)

- Route alerts to channels people actually watch (WhatsApp group/email/phone push) — decide with the team.
- Page-worthy: site down, error rate spike, Document DB unavailable, auth failures surge, failed backfills, notification provider failing.
- Ticket-worthy: slow queries, rising costs, dependency vulnerabilities.
- Keep a short runbook per alert in `docs/runbooks/` (what it means, first three checks, who decides rollback).

## 8. Targets (to agree with the pilot church, then record)

Suggested starting points: availability ~99.5% monthly, p95 API latency under ~800 ms from Dar es Salaam, error rate under 1%, restore from backup tested quarterly, critical vulnerability patched within days. These are goals to measure, not promises, until real data exists.

## 9. Cost awareness

Review monthly: Node host usage, Twigga Auth/Document DB/storage usage, SMS/WhatsApp spend (the easiest cost to run away), and email. Set budget alerts. Extraction triggers in `07` include sustained cost pressure.

## 10. Background work (when needed)

- Scheduled tasks: a host scheduler calls a small authenticated endpoint that enqueues work.
- Async work (messaging, exports, reconciliation): queue/workflow service chosen by ADR; handlers are idempotent, retry safely, and report failures to monitoring.
- Never block a user request on slow third-party calls (SMS, payment, email): enqueue, return, update status later.

## 11. Data lifecycle

- Retention rules per data class (decided with the church and legal advice); scheduled, audited deletion/anonymisation.
- Member requests for access/correction/deletion have a documented procedure and an audit trail.
- Test data generated synthetically; never copy production into lower environments without anonymisation.
