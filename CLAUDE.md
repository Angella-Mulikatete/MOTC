# MOTC project instructions

Project documentation lives in [`docs/`](docs/README.md). Read the relevant doc before changing an area you haven't worked in.

## Keep the docs current

Every change that alters behaviour, an interface or the structure of the system updates the matching docs **in the same change** (same commit or PR), not later. Code and docs must never disagree.

| If you change… | Update |
|---|---|
| A requirement, user-facing behaviour, limit, fee or validation rule | `docs/srs.md` (requirement text and its status) |
| An API route, request/response contract, service, job, provider, callback or env variable | `docs/architecture/backend.md` |
| A page, route, feature folder, client state/storage, data fetching or UI system | `docs/architecture/frontend.md` |
| A container, external system, deployment or the tech stack | `docs/architecture/overview.md` |
| A payment step, order status, transition or money-safety guard | `docs/payment-flows.md` |
| A table, column, index, enum or migration | `docs/database.md` (including the Mermaid ERD) |
| Code quoted in the walkthrough (quotes, orders, stream, singleton, repositories) | `docs/code-walkthrough.md` (snippets and line numbers) |
| Setup steps or scripts | `README.md` |

Rules:
- Describe what the code does now. Mark anything planned or unfinished as such; never document intended behaviour as built.
- Add a dated line to the changelog in `docs/README.md` for every doc update.
- If a change makes a doc section wrong and you can't fix it in the same change, flag it in your summary to the user.
- Never put secrets, API keys or real customer data in docs.
