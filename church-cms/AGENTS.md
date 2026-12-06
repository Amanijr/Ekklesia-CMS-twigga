<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ekklesia Project Constitution & Ecosystem Philosophy (Mandatory)

If your agent session started inside `church-cms/`, read these files at the repository root **before** planning or editing anything:

1. [`../AGENTS.md`](../AGENTS.md) — universal Ekklesia agent constitution, the **6 Core Implementation Philosophies**, non-negotiable security/tenancy rules, and task routing.
2. [`../docs/13-ecosystem-and-social-platform-vision.md`](../docs/13-ecosystem-and-social-platform-vision.md) — how `church-cms` serves both parish operations and the **Ekklesia Christian platform ecosystem** (foremost the standalone Christian social media platform), how shipped Stage-1 social modules (`member-home`, `member-posts`, `pastoral`, `media`, `_ekklesia/compose`, `_ekklesia/member-surfaces`, `post-card`) fit together, and the strict parish privacy firewall.
3. [`../docs/AGENTS.md`](../docs/AGENTS.md) — full engineering constitution, layer dependency rules (`src/modules/**` must never import `next/*`, `react`, or `src/app/**`), and tiny-commit workflow.

