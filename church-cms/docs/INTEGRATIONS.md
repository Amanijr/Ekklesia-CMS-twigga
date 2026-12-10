# Integrations

Outbound and inbound third-party seams for the church CMS. **Secrets stay in env** — never in the database.

## Status

| Integration | Purpose | Status |
|---|---|---|
| **Sendly** | Live SMS and MFA Verify | **Wired** — `NOTIFY_PROVIDER=sendly` |
| **Resend** | Transactional email | **Wired** — `RESEND_API_KEY` |
| **SMSGate** | Real SMS while testing (Android SIM / cloud API) | **Wired** — same API as RentFlow |
| **Briq (Karibu)** | SMS + WhatsApp leadership blasts | Production candidate — adapter + webhook live |
| Auth | Login / session | **Wired** — Twigga CMS session bridge (ADR-0005, `AUTH_PROVIDER=twigga`). Cookie `ekklesia.twigga_session`. `/api/v1/auth/*` |
| Object storage | Media / import files | **Wired** — `STORAGE_PROVIDER=twigga` by default (bucket `3N9nREvgbNZnFKS3VNjZHUpNt9d`). `local` keeps disk media |
| Document DB | Tenant documents | **Wired** — `DB_PROVIDER=twigga` by default. Nested `churches/{churchId}/…` |
| Twigga (BongoCloud) | Auth / Document DB / Storage / Hosting | ADR-0005 — `platform/twigga` + env `TWIGGA_*` |
| Mobile money | Offering/pledge settlement | Seam only (`/api/v1/webhooks/mobile-money/*` later) |
| Sentry | Errors | Env name reserved |

## Sendly — live SMS, email, and Verify

Docs: https://docs.usesendly.cc · Base URL: `https://api.usesendly.cc`

```bash
NOTIFY_PROVIDER=sendly
SENDLY_API_KEY=…                 # or SENDLY_KEY; SMS + Email + Verify channels
SENDLY_BASE_URL=https://api.usesendly.cc
SENDLY_SENDER_ID=                # optional approved SMS name
SENDLY_EMAIL_FROM=               # optional verified email sender
SENDLY_WEBHOOK_SECRET=whsec_…
```

- **SMS:** `POST /v1/messages`; message jobs use `POST /v1/messages/batch` in chunks of 100. Stores `sendly:msg:{id}`.
- **Email:** transactional mail uses Resend when `RESEND_API_KEY` is set. Sendly Email remains a fallback.
- **Verify:** MFA phone codes use `POST /v1/verifications` with the CMS-generated code. Successful Twigga checks call `/confirm`.
- **Balance:** platform messaging overview polls `GET /v1/balance`.
- **Webhooks:** `POST /api/v1/webhooks/sendly` verifies Standard Webhooks signatures.

WhatsApp stays on Briq / other adapters; Sendly WhatsApp is not enabled.

## Resend — transactional email

Docs: https://resend.com/docs · Domain: `ekklessia.app`

```bash
RESEND_API_KEY=…
RESEND_FROM="Ekklesia <noreply@ekklessia.app>"
RESEND_WEBHOOK_SECRET=whsec_…
```

Webhook URL: `https://<your-host>/api/v1/webhooks/resend`

Used for MFA OTP email, member invites, PIN recovery, join approval, church registration, and platform test mail. The `from` domain must match the verified Resend domain.

## SMSGate — testing SMS

Docs: https://docs.sms-gate.app/ · Same contract as RentFlow (`SmsGateGateway`).

```bash
NOTIFY_PROVIDER=smsgate
SMSGATE_URL=https://api.sms-gate.app/3rdparty/v1/messages   # or http://<phone-ip>:8080/message
SMSGATE_USERNAME=…
SMSGATE_PASSWORD=…
SMSGATE_TIMEOUT=15
SMS_TEST_RECIPIENTS=+2557…,+2557…   # or * on a controlled phone
```

- **Request:** Basic auth + `POST` `{ "textMessage": { "text" }, "phoneNumbers": ["+255…"], "priority": 100 }`
- **Response:** stores gateway `id` as `providerRef`
- Numbers outside `SMS_TEST_RECIPIENTS` are refused (no send)
- Not a production billable path — use Briq (or another provider) for live church blasts

## Briq (Karibu) — messaging

Docs: https://docs.briq.tz · Base URL: `https://karibu.briq.tz`

| Flow | Endpoint |
|---|---|
| Queue blast | `POST /api/v1/message-jobs` |
| Send via Briq | `POST /api/v1/message-jobs/{id}/dispatch` |
| Briq callbacks | `POST /api/v1/webhooks/briq` |

### Env

```bash
NOTIFY_PROVIDER=briq
BRIQ_API_KEY=…                 # dashboard → API keys
BRIQ_SENDER_ID=CrossLife       # approved SMS sender ID
BRIQ_BASE_URL=https://karibu.briq.tz
BRIQ_APP_ID=…                  # optional; enables webhooks + app_id check
BRIQ_WHATSAPP_SENDER=…         # optional WhatsApp sender / phone_number_id
BRIQ_WEBHOOK_SECRET=…          # X-Briq-Signature HMAC secret
# NOTIFY_AUTO_DISPATCH=0
```

Local/dev without credentials: keep `NOTIFY_PROVIDER=stub`.

### Behaviour

- **SMS:** `POST /v1/message/send-instant` with one recipient per delivery; stores `briq:job:{job_id}` then upgrades to `briq:msg:{message_id}` on `sms.sent`.
- **WhatsApp:** `POST /v1/whatsapp/messages/text` — needs an open 24h window; cold outreach should use Briq **templates** (wire later if needed). Prefer SMS for church-wide Sunday reminders.
- **Webhooks:** verify `X-Briq-Signature: sha256=<hex>` over raw body. Handles `sms.sent` / `sms.delivered` / `sms.failed` / `sms.expired` (+ WhatsApp equivalents).

Register webhook URL in Briq developer app: `https://<your-host>/api/v1/webhooks/briq` (HTTPS required).

## Other adapters

| `NOTIFY_PROVIDER` | Use |
|---|---|
| `stub` | Fake send for local/UAT |
| `smsgate` | Real SMS via Android SMS Gateway (testing; RentFlow-compatible) |
| `sendly` | Live SMS, email, and MFA Verify |
| `briq` | Production Tanzania path |
| `http` | Generic JSON gateway (legacy/tests) |
