# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary:** Church administrators and authorised leaders — running day-to-day parish operations (people, households, membership, ministries, events, attendance, finance foundations, messaging, and church settings) for their own church.

**Also served:** Members (phone-first portal: home, events, check-in, giving overview, community, notifications, profile). Platform operators (separate subdomain console for cross-church health, security, audit, and church oversight). Design and product defaults prioritise admin operational success unless a surface is explicitly member- or operator-facing.

## Product Purpose

**Ekklesia** is a church management system for real parish life. It helps church staff run operations in one place and gives members a simple phone-first way to stay connected, with strict isolation so one church’s data never mixes with another’s.

**First pilot:** CrossLife Mission Network (Tanzania), currently a single-church operation. Long-term direction is a reusable multi-church product after pilot validation.

**Success:** Staff can complete core pastoral/admin workflows reliably; members can use the portal on phones over slow or unstable networks; tenant isolation and privacy hold under real use. Stages 1–4 MVP are in place; Stage 5 (CrossLife pilot readiness) is the current delivery focus.

## Positioning

Built for phones first, constrained connectivity, and eventually English + Swahili, with mobile money (M-Pesa and similar) planned later for giving — not a desktop-first Western church SaaS clone. Architecture and product rules treat the versioned `/api/v1` API and per-church tenancy as the product boundary: capabilities are server-authorised, configurable per church where variability is expected, and not hard-coded to CrossLife labels.

## Operating Context

- **Surfaces:** Admin app, member portal, and platform operator console (dedicated subdomain).
- **Pilot org baseline:** CrossLife leadership and ministry structure as published on crosslife.live (starting reference, not proof of every access right).
- **Environments:** Web on phones and desktops; Africa/Dar_es_Salaam display time; UTC storage; money as integer minor units + currency; phones in E.164.
- **Auth:** Better Auth — member PIN; admin MFA/OTP.
- **Sustainable social foundation (in product, not a separate social app):** announcements, events, ministries/community, and member home feed pieces that a church can publish once and reuse for parish life — calm in-app presence first; external social channels later. Prefer shareable church moments over feeds-for-feeds-sake.

**Out of current scope:** Branch/multi-campus workflows, native mobile apps, production CrossLife data as seed, SaaS self-service church onboarding, and a standalone social/community network app (future, not first release).

## Capabilities and Constraints

**In product today (MVP through Stage 4):** people & households; membership journeys; ministries; events, registrations, sessions, check-in; finance funds/offerings/pledges foundations; messaging announcements/templates/jobs; admin settings; member portal basics; platform operator console.

**Hard constraints:** every church-owned query scoped by server-session `church_id`; no Server Actions for business operations; no real member/pastoral/financial PII in fixtures, commits, or screenshots (synthetic seed only); CrossLife has no branches — do not build branch management in the MVP.

**Open / undecided for later:** depth of finance beyond ledger foundations; mobile-money giving; full Swahili coverage rollout; multi-campus when CrossLife grows; dedicated backend extraction when scale warrants it.

## Brand Commitments

- **Name:** Ekklesia (product). CrossLife Mission Network is the pilot church, not the permanent product identity.
- **Mark:** Approved fish + integrated cross; geometry must not be redesigned. Canonical assets under `/branding/` and `<BrandMark>`; do not use old geometric “E” placeholders in UI.
- **Voice / personality (binding from brand docs):** calm, warm, trustworthy, reverent but modern; ivory/white with charcoal structure; gold as a quiet accent, never a theme.
- **Typography commitments already in brand usage:** DM Sans for UI; Fraunces italic only for scripture/devotional quote class; no Inter.
- **Anti-references:** FundFlow is a structural/engineering lesson source only (not a visual identity to copy wholesale); RentFlow is banned as reference.

## Evidence on Hand

- Product overview and principles: `README.md`, `docs/AGENTS.md`, `docs/cms-cursor-kit/PROJECT_CONTEXT.md`
- Brand and UI system: `docs/ekklesia/brand-usage.md`, `design-tokens.md`, `visual-direction.md`, assets under app `/branding/`
- CrossLife public org baseline: https://www.crosslife.live/, leadership and ministries pages
- Pilot/status: `church-cms/docs/PILOT_READINESS.md`, `STAGE_GATES.md`
- **Do not fabricate:** real CrossLife member data, testimonials, pricing, licensing claims, or unverified hierarchy/approval chains beyond published website baseline

## Product Principles

1. **Tenant isolation is non-negotiable** — one church never sees another’s data; church identity comes from the server session.
2. **Pilot truth before productisation** — validate with CrossLife’s real single-church operations; configure variation rather than hard-coding; defer branches and speculative SaaS admin.
3. **Phones and constrained networks first** — admin and member experiences must remain usable on small screens and slow links.
4. **Domain distinctions stay sharp** — person ≠ account; membership ≠ ministry participation; title ≠ system permission; financial event ≠ settled payment.
5. **Privacy by default** — no real PII in seeds, logs, or screenshots; least privilege and audit for sensitive pastoral and financial actions.

## Accessibility & Inclusion

- Target bilingual readiness (English + Swahili): avoid truncating headings; allow wrapping; all user-facing strings through i18n.
- Contrast and focus minima from brand usage: body text ≥ 4.5:1; large text/UI glyphs ≥ 3:1; visible focus rings; touch targets ≥ 44px; status never by colour alone.
- Design for bright outdoor screens and low bandwidth; do not assume high-end devices.
