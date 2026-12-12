# Kingdom Congress Twigga seed

Refined from `kingdom-congress-seed.json` into Twigga documents that Ekklesia can read.

## Generate and seed staging

From the repository root:

```bash
node kingdom-congress-ekklesia-seed/twigga/generate.mjs
```

The generator validates document keys, tenant boundaries, fixture email addresses and credential hashes locally. For a Twigga MCP load, use `documents.json` with an isolated staging project and database. Before writing, check the demo slug and user IDs for collisions with any existing data. The document IDs are stable, so loading the same fixture again can overwrite its existing records.

The generator leaves the shared permission catalogue to the target environment's bootstrap. The fixture includes a demo support case and the pastoral and member post IDs in `id-map.json`. An existing staging operator can open a support session against that case and exercise the content metadata inspection workflow. No operator grants, live support sessions, recovery tokens or provider results are seeded.

## Tenant

- Slug: `kingdom-congress-demo`
- Church id is recorded in `id-map.json`
- Profile and settings documents use id `self`
- Church-owned documents include matching `churchId`

## Test accounts

Every seeded account uses the local test PIN `123456`. Credential documents store `twigga-scrypt` hashes only.

Login with email, or with the Tanzania E.164 phone stored on the account. Use the fixture email from `accounts.json`. The remapped phone values are for local validation with stub delivery only. Keep live SMS and email disabled for this dataset.

Member accounts (`member` role only) sign in with PIN.

Accounts with any role other than `member` are admin-dashboard users. They have MFA enabled, which session resolution requires. After PIN, complete the OTP challenge. For local reveal, set `AUTH_OTP_DEV_REVEAL=1` and `ALLOW_DEV_AUTH=1` outside production.

| Code | Email | Phone | Role |
| --- | --- | --- | --- |
| KC-0001 | daniel.whitaker@example.test | +255700010001 | church_administrator |
| KC-0002 | rachel.bennett@example.test | +255700010002 | senior_pastor |
| KC-0003 | michael.reed@example.test | +255700010003 | pastoral_leadership |
| KC-0004 | esther.coleman@example.test | +255700010004 | pastoral_leadership |
| KC-0005 | jonathan.brooks@example.test | +255700010005 | department_head |
| KC-0006 | grace.mitchell@example.test | +255700010006 | department_head |
| KC-0007 | samuel.price@example.test | +255700010007 | department_head |
| KC-0008 | naomi.foster@example.test | +255700010008 | department_head |
| KC-0009 | caleb.morgan@example.test | +255700010009 | ministry_leader |
| KC-0010 | hannah.turner@example.test | +255700010010 | ministry_leader |
| KC-0011 | peter.hayes@example.test | +255700010011 | ministry_leader |
| KC-0012 | olivia.james@example.test | +255700010012 | announcer |
| KC-0013 | isaac.ward@example.test | +255700010013 | member |
| KC-0014 | miriam.parker@example.test | +255700010014 | member |
| KC-0015 | andrew.bishop@example.test | +255700010015 | member |
| KC-0016 | lydia.ross@example.test | +255700010016 | member |
| KC-FIN | finance.officer@example.test | +255700010017 | finance_officer |

GUEST is a public role and is not seeded as church RBAC.

## Mapping notes

- Locations become `branch` units. Departments become `department` or `ministry` units under HQ.
- Source role permissions are replaced with Ekklesia permission codes from the church role templates.
- Pastoral `daily_verse` maps to `bible_verse`. `prayer_guide` maps to `prayer_resource`.
- Published source events map to event status `scheduled`. Confirmed registrations are embedded with status `registered`.
- Document metadata is seeded on `media_assets`. Storage keys remain placeholders until files are uploaded.
- Prayer requests map to `member_service_requests` with `serviceType: counselling`, because the platform has no prayer-request collection.
- Locale is `en`. Timezone is `Africa/Dar_es_Salaam` for CMS display. Finance module stays disabled, matching the source settings. A finance officer account is included for later finance tests.
- Appointment records do not grant roles. Role assignments are written separately.
