# MOTC documentation

Documentation for MOTC Uganda, a Bitcoin OTC desk that buys and sells sats over Lightning against MTN and Airtel mobile money.

| Document | What it covers | Read it if you are… |
|---|---|---|
| [Software Requirements Specification](srs.md) | What the system must do: features, business rules, non-functional requirements, with implementation status and open questions | product, design, QA, stakeholders |
| [System overview](architecture/overview.md) | Context diagram, containers, codebase map, tech stack, environments | anyone new to the project |
| [Backend architecture](architecture/backend.md) | Layers, services, API routes, jobs and worker, providers, callbacks, security, configuration, testing | backend engineers |
| [Frontend architecture](architecture/frontend.md) | Routes, feature folders, state and data fetching, live updates, UI system, ops console | frontend engineers, designers |
| [Payment flows](payment-flows.md) | Buy and sell step by step, order statuses, callbacks, ops actions, double-payment guards | everyone touching money movement |
| [Database](database.md) | ERD, every table and column, enums, repositories | backend engineers, data/ops |
| [Deploying on Railway](deployment-railway.md) | The test deployment: services, variables, admin accounts, deploying a change, every problem met and its fix, open items | whoever deploys or debugs the test environment |
| [Code walkthrough](code-walkthrough.md) | Line-by-line tour of the quote and order code path | engineers learning the codebase |

Diagrams are written in [Mermaid](https://mermaid.js.org) and render on GitHub and in VS Code's Markdown preview.

## Keeping these docs current

Any change to behaviour, routes, contracts, schema, environment variables or architecture updates the matching document in the same change. The mapping from code area to document is in the project [`CLAUDE.md`](../CLAUDE.md). Each update gets a line in the changelog below.

## Changelog

| Date | Change |
|---|---|
| 2026-12-03 | New [Deploying on Railway](deployment-railway.md) guide (setup as actually done, deploying changes, admin accounts, troubleshooting, production-build-only bugs, open items). Overview (environments, deployment) and README (Railway steps) corrected: deploy settings are set by hand, the worker needs the web service's variables, Blink is currently mainnet. |
| 2026-12-03 | Blink sell invoices send the order ref lower-cased as `externalId` (Blink rejects uppercase): backend (Lightning providers). |
| 2026-12-03 | Clearer errors: payment provider failures return 503 with a plain message, the browser explains offline and non-JSON error pages, and `HttpError` is matched by brand (not `instanceof`) so rule messages survive the production bundling: SRS NFR-UX-1, backend (HTTP layer), frontend (API client), code walkthrough (quotes route). |
| 2026-12-02 | Removed the dotted background from the home hero, how-it-works and quiz sections (`dot-grid` utility and `--dot` tokens deleted): frontend (UI system). README: testing Bitcoin on signet (Blink staging test wallets, buy/sell testing, faucets, test tooling). |
| 2026-11-30 | Railway test deployment (Dockerfile, `railway/` configs, `GET /api/health`, `SITE_PASSWORD` proxy) and MTN sandbox float exemption: overview (deployment, environments), backend (routes, mobile money, security, configuration), payment flows (`pay-momo`), SRS open question 10, README. |
| 2026-11-27 | Live BTC/UGX rate (CoinGecko × open.er-api, fails closed, `RATE_PROVIDER`) and local Lightning addresses for buy testing on Polar (`bun run lnurl:dev`, `LNURL_ALLOW_HTTP`): SRS RATE-2/RATE-4/ORD-2, backend, overview, frontend, README. |
| 2026-11-25 | Initial documentation set: SRS, system overview, backend and frontend architecture, payment flows, database ERD, code walkthrough. Converted from the earlier architecture, flows, walkthrough and ERD pages and brought up to date with commit `7615d93` (provider webhooks and ops console). |
