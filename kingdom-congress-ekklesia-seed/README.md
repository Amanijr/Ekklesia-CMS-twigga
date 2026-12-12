# Kingdom Congress — Ekklesia Demo Seed

## What this is
A platform-neutral demo dataset for an Ekklesia tenant inspired by publicly available Kingdom Congress material. It includes an organization profile, organizational hierarchy, role templates, fictional demo users, events, pastoral content, documents, announcements, community posts, prayer requests, and event registrations.

## Important limitations
- This is **not** a Twigga API request body. The supplied Twigga documentation URL could not be retrieved in this session, so no undocumented endpoint, SDK method, or field contract has been assumed.
- All people, emails, phone numbers, attendance and operational assignments are fictional. Emails use `example.test`; do not attempt to send mail to them.
- No passwords or authentication secrets are included.
- Document storage keys are placeholders. Upload actual files through Twigga Storage and replace the keys with returned file identifiers.
- The real Kingdom Congress reference is a Christian leadership forum/network. The dataset models it as a `christian_leadership_network`, not as a conventional local church.

## Recommended import order
1. Organization / tenant
2. Locations
3. Departments
4. Roles and permissions
5. Users and memberships
6. Events
7. Pastoral content
8. Documents
9. Announcements
10. Community posts
11. Prayer requests
12. Event registrations

## Mapping to the Ekklesia domain
| Seed section | Ekklesia concept |
|---|---|
| organization | Tenant / organization profile |
| locations | HQ and district-level organizational units |
| departments | Admin-configured departments |
| roles | RBAC role templates |
| users | Person records + tenant memberships |
| events | Gatherings and event management |
| pastoral_content | Devotionals, verses and prayer guides |
| documents | Position papers, resolutions and decrees |
| announcements | Official organization updates |
| community_posts | Moderated member community |
| prayer_requests | Private prayer requests |
| event_registrations | Member event participation |

## Before adapting to Twigga
Use the current Twigga SDK documentation to confirm:
- SDK package name and initialization
- authentication and project/account setup
- database/collection/table creation model
- record insert/batch insert syntax
- relationship and unique-index support
- storage upload API and returned file identifiers
- server-side security rules and tenant isolation
- whether seed scripts run from Node/TypeScript, REST, or another runtime

Then create an adapter that maps this canonical JSON to the actual Twigga schema. Keep the canonical file independent of Twigga so the dataset remains reusable if the backend changes.
