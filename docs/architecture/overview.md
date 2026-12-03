# System overview

MOTC Uganda is a Bitcoin over-the-counter (OTC) desk. Customers **buy** sats by paying Uganda shillings (UGX) from MTN or Airtel mobile money and receive them at a Lightning address, or **sell** sats by paying a Lightning invoice and receive UGX on their phone. An ops team watches orders and resolves exceptions through an internal console.

Related: [Backend](backend.md) · [Frontend](frontend.md) · [Payment flows](../payment-flows.md) · [Database](../database.md) · [SRS](../srs.md)

## System context

Who and what MOTC talks to.

```mermaid
flowchart LR
    C(["Customer<br/>phone browser"])
    O(["Ops operator"])
    subgraph MOTC["MOTC"]
        APP["Web app + API<br/>Next.js"]
        WK["Worker<br/>bun run worker"]
    end
    MTN["MTN MoMo Open API<br/>Collection + Disbursement"]
    AIR["Airtel Africa Open API<br/>Collection + Disbursement"]
    LN["Lightning provider<br/>Blink or LND"]
    LA["Customer's Lightning wallet<br/>(Lightning address / invoice)"]
    RT["Market data<br/>CoinGecko + open.er-api"]
    C -- "quotes, orders, live status" --> APP
    O -- "/admin console" --> APP
    WK -- "request to pay, transfer, status" --> MTN
    WK -- "collect, disburse, status" --> AIR
    APP -- "create invoice" --> LN
    WK -- "pay invoice, invoice status" --> LN
    WK -- "LNURL-pay: fetch invoice" --> LA
    APP -- "BTC/USD, USD/UGX" --> RT
    MTN -. "callbacks" .-> APP
    AIR -. "callbacks" .-> APP
    LN -. "Blink callbacks" .-> APP
```

## Containers

The deployable parts and the data stores they share.

```mermaid
flowchart TB
    subgraph Browser
        UI["React 19 UI<br/>TanStack Query, EventSource"]
    end
    subgraph Web["Web process · Next.js 16 (next start)"]
        PAGES["Pages<br/>app/(site), app/admin"]
        API["Route handlers<br/>app/api/*"]
        SA["Server actions<br/>app/admin/actions.ts"]
    end
    subgraph Worker["Worker process · Bun"]
        JOBS["BullMQ worker<br/>queue 'orders'"]
    end
    PG[("PostgreSQL 17<br/>source of truth")]
    RD[("Redis 7<br/>job queue + pub/sub")]
    UI -- HTTPS / SSE --> API
    UI --> PAGES
    API --> PG
    SA --> PG
    API -- enqueue --> RD
    JOBS -- consume --> RD
    JOBS --> PG
    JOBS -- "publish order updates" --> RD
    RD -- "subscribe" --> API
```

| Container | Runs | Responsibilities |
|---|---|---|
| **Web** | `next start` (Next.js 16, Node runtime) | Serves the customer site and the ops console, the JSON API, the SSE order stream and provider callbacks. Creates quotes, orders and sell invoices. Enqueues background work. |
| **Worker** | `bun run worker` ([`worker/index.ts`](../../worker/index.ts)) | Runs every order job (expiry and all payment steps). The only process that calls mobile money providers and pays Lightning invoices. Scales by running more copies. |
| **PostgreSQL** | Docker locally (`localhost:5433`) | Quotes, orders, audit trail, payment legs, callbacks, support messages, ops accounts and settings. See [Database](../database.md). |
| **Redis** | Docker locally (`localhost:6380`, AOF persistence) | BullMQ job queue (delayed jobs survive restarts) and the `motc:order-updates` pub/sub channel. |

**Fallbacks for local development:** without `DATABASE_URL` the app uses in-memory storage; without `REDIS_URL` jobs run on in-process timers inside the web process; without real provider credentials every provider is a mock and a simulator drives orders through their statuses.

## Codebase map

```
app/                 Next.js App Router
  (site)/            customer pages (home, order, transactions, guide, learn, support, settings)
  admin/             ops console pages and server actions
  api/               JSON API, SSE stream, provider callbacks
features/            UI features: components, hooks, content and contracts per feature
components/          shared UI: layout, shared widgets, shadcn/ui primitives
hooks/, lib/         client hooks and helpers (theme, storage, formatting, API client)
core/                pure domain logic: pricing, order state machine, refs, validation
server/              backend services, repositories, providers, jobs, callbacks, admin
worker/              background job worker entry point
scripts/             one-off tools (MTN sandbox, Polar setup, local Lightning address, admin accounts)
railway/             Railway service configs (web, worker); the image is the root Dockerfile
proxy.ts             optional site password (SITE_PASSWORD) for test deployments
docs/                this documentation
```

## Technology stack

| Concern | Choice |
|---|---|
| Language | TypeScript 5 |
| Runtime and package manager | Bun 1.3 (scripts, worker), Node.js (Next.js server) |
| Web framework | Next.js 16 (App Router, Cache Components, Turbopack), React 19 |
| UI | Tailwind CSS 4, shadcn/ui on Radix UI, lucide-react icons |
| Client data | TanStack Query 5, react-hook-form, zod 4 |
| Database | PostgreSQL 17, Drizzle ORM, drizzle-kit migrations |
| Jobs and messaging | Redis 7, BullMQ, ioredis |
| Lightning | Blink (GraphQL API) or LND (REST), LNURL-pay for Lightning addresses, `light-bolt11-decoder` |
| Mobile money | MTN MoMo Open API, Airtel Africa Open API |
| Rates | CoinGecko (BTC/USD) × open.er-api.com (USD/UGX) |
| Testing | Vitest (unit and integration), Polar regtest for LND |
| Local services | Docker Compose |

## Environments

| Environment | Storage | Jobs | Providers |
|---|---|---|---|
| Quick dev | in memory | in-process timers | mocks + simulator |
| Full local | Postgres + Redis (Docker) | worker process | any mix: e.g. MTN sandbox (EUR) with Airtel mocked, Lightning on Polar regtest or Blink staging |
| Test deployment (Railway) | Railway Postgres + Redis | `MOTC-worker` service | MTN sandbox, Airtel mocked, Blink **mainnet** with a small balance and caps (Blink staging/signet planned); whole site behind `SITE_PASSWORD`. See [Deploying on Railway](../deployment-railway.md). |
| Production | managed Postgres + Redis | one or more workers | MTN and Airtel live (UGX), Blink or LND on mainnet with `LIGHTNING_LIVE=true` |

## Deployment

A test deployment runs on [Railway](https://railway.com). Production hosting, CI/CD, backups and monitoring are not decided yet (see the [SRS open questions](../srs.md#appendix-b-open-questions)).

One image, built from [`Dockerfile`](../../Dockerfile) (Node 24 + Bun), serves both app services. The build needs no secrets: settings are read when a process starts.

| Railway service | Config | Runs |
|---|---|---|
| `MOTC-web` | start command, pre-deploy step and health check set by hand in the service settings (mirrors [`railway/web.json`](../../railway/web.json), which Railway did not pick up) | `next start` on `$PORT` (8080). Before each deploy: `bun run db:migrate`. Health check: `GET /api/health`. |
| `MOTC-worker` | start command set by hand (mirrors [`railway/worker.json`](../../railway/worker.json)) | `bun worker/index.ts`, restarted on failure. |
| Postgres, Redis | Railway databases | `DATABASE_URL`, `REDIS_URL` referenced by both services |

Auto-deploy is off: each change is deployed with **Deploy Latest Commit** per service. Full guide, troubleshooting and open items: [Deploying MOTC on Railway](../deployment-railway.md).

Migrations run only from `web`, so a deploy that changes the schema may briefly run the old `worker` against the new schema (or the reverse). Keep migrations additive.

When `SITE_PASSWORD` is set, [`proxy.ts`](../../proxy.ts) puts the whole site behind HTTP Basic auth, except provider callbacks (`/api/callbacks/*`, which have their own tokens and signatures) and `/api/health`. Step-by-step setup is in the [README](../../README.md#deploying-to-railway-test-environment).
