# Backend architecture

The backend runs inside the same Next.js 16 app as the frontend (route handlers under `app/api/`), plus a separate worker process for background jobs. It is organised as **ports and adapters**: business rules in the middle depend only on interfaces, and swappable implementations (Postgres or memory, real providers or mocks) plug in at one composition root.

Related: [System overview](overview.md) · [Payment flows](../payment-flows.md) · [Database](../database.md) · [Code walkthrough](../code-walkthrough.md)

## Layers

Each layer only calls the one below it. The browser never reaches a provider.

```mermaid
flowchart TB
    subgraph HTTP["HTTP · app/api/*"]
        R1["Route handlers<br/>validate with zod, call one service"]
        R2["SSE stream<br/>/api/orders/[ref]/stream"]
        R3["Provider callbacks<br/>/api/callbacks/{mtn,airtel,blink}"]
        R4["Ops console<br/>app/admin + server actions"]
    end
    subgraph SVC["Services · server/"]
        S1[QuoteService]
        S2[OrderService]
        S3[PaymentWorkflow]
        S4[AdminActions / AdminAuthService]
        S5[SupportService]
    end
    subgraph CORE["Core · core/ (no I/O)"]
        C1["Pricing<br/>core/trade"]
        C2["Order state machine<br/>core/orders"]
    end
    subgraph ADP["Adapters"]
        A1[("Postgres · Drizzle")]
        A2["Lightning<br/>mock · Blink · LND"]
        A3["Mobile money<br/>mock · MTN · Airtel"]
        A4[("Redis<br/>BullMQ + pub/sub")]
    end
    HTTP --> SVC
    SVC --> CORE
    SVC --> ADP
```

| Layer | Folder | Rule |
|---|---|---|
| HTTP | `app/api/`, `app/admin/` | Thin: parse and validate input, call one service, return JSON. `handle()` in [`server/lib/http.ts`](../../server/lib/http.ts) turns an `HttpError` into a JSON error response with its status and message, a `ProviderError` (Lightning, MTN or Airtel failed or timed out) into a 503 "We couldn't reach our payment partner just now…" with `Retry-After: 60`, and anything else into a 500 "Something went wrong on our side…". Details go to the log only. Errors are recognised with `isHttpError()` (a `Symbol.for` brand) and by name, never `instanceof`: the production build bundles pages and API routes separately, each with its own copy of these classes, while services are shared through `singleton()`. |
| Services | `server/quotes`, `server/orders`, `server/payments`, `server/admin`, `server/support`, `server/callbacks` | Business rules. Receive dependencies through the constructor (dependency injection) and import them as **types only**. |
| Core | `core/` | Pure functions and types: pricing, the order state machine, order refs, phone-number validation. No database, network or clock access, so it is fast and fully unit-tested. |
| Adapters | `server/db`, `server/providers`, `server/jobs`, `server/lib/redis.ts` | Talk to the outside world behind interfaces (`QuoteRepository`, `LightningProvider`, `MobileMoneyProvider`, `JobScheduler`, `OrderEventBus`). |

## Composition root

[`server/orders/index.ts`](../../server/orders/index.ts) is the one file that builds the shared objects and wires them together. Each is created once per process through [`singleton()`](../../server/lib/singleton.ts), which keeps one instance per name on `globalThis` so it survives dev hot reloads and is shared by every route.

| Object | Built from |
|---|---|
| `orderEvents` | `RedisOrderEventBus` when `REDIS_URL` is set, otherwise `InMemoryOrderEventBus` |
| `jobScheduler` | `BullMqScheduler` when `REDIS_URL` is set, otherwise `InProcessScheduler` (timers) |
| `quoteService` | `QuoteService(repositories.quotes, rateProvider)` |
| `orderService` | `OrderService({ orders, quotes, events, scheduler, lightning })` |
| `paymentWorkflow` | `PaymentWorkflow({ orders, records, lightning, resolver, momo, scheduler, limits })` |
| `handleOrderJob` | the job handler shared by the worker and the in-process scheduler |

Other factories: [`server/db/repositories/index.ts`](../../server/db/repositories/index.ts) (Postgres or memory), [`server/providers/index.ts`](../../server/providers/index.ts) (real or mock providers), [`server/callbacks/index.ts`](../../server/callbacks/index.ts) (callback routes), [`server/admin/index.ts`](../../server/admin/index.ts) (ops console).

## Services

| Service | File | Responsibilities |
|---|---|---|
| `QuoteService` | [`server/quotes/quote-service.ts`](../../server/quotes/quote-service.ts) | Prices a quote from the current rate (`previewQuote` in core), sets its expiry (buy 90 s, sell 15 min), saves it, and claims it exactly once (404 missing, 410 expired, 409 used). |
| `OrderService` | [`server/orders/order-service.ts`](../../server/orders/order-service.ts) | Creates orders (idempotency key, quote claim, Lightning invoice for sells, expiry job). Owns **every** status change through `advance()`: validate with the state machine, save with a version check, publish to the event bus. |
| `PaymentWorkflow` | [`server/payments/payment-workflow.ts`](../../server/payments/payment-workflow.ts) | The money steps, one job each (see [Payment flows](../payment-flows.md)). Reacts to callbacks (`onMomoCallback`, `onLightningCallback`) and ops retries (`retryPayout`). |
| `AdminAuthService` | [`server/admin/auth-service.ts`](../../server/admin/auth-service.ts) | Ops sign-in: email + scrypt password + TOTP. Locks an account for 15 min after 5 failures. Never says which factor was wrong. |
| `AdminActions` | [`server/admin/admin-actions.ts`](../../server/admin/admin-actions.ts) | Retry payout, mark refunded, mark failed, pause/resume trading. Operator role and a written reason required; audited as `admin:<email>`. |
| `adminQueries` | [`server/admin/admin-queries.ts`](../../server/admin/admin-queries.ts) | Read side of the console: order lists (`review`, `stuck` = unchanged for 15 min while in progress, `all`), order detail, Lightning float. |
| `SupportService` | `server/support/` | Stores contact-form messages. |

## API routes

| Method and path | Handler | Purpose |
|---|---|---|
| `GET /api/rates` | [`app/api/rates/route.ts`](../../app/api/rates/route.ts) | Current UGX/BTC rate and fees. Always request-time. 503 when no recent rate is available. |
| `POST /api/quotes` | [`app/api/quotes/route.ts`](../../app/api/quotes/route.ts) | Create a quote. 503 if ops paused that side or no recent rate is available. |
| `POST /api/orders` | [`app/api/orders/route.ts`](../../app/api/orders/route.ts) | Create an order (optional `Idempotency-Key` header). 201 new, 200 repeat. Starts the payment flow. 400 for a `name@localhost` Lightning address unless `LNURL_ALLOW_HTTP=true`. |
| `GET /api/orders?refs=…` | same | Batch lookup of up to 50 refs for the device's saved orders. |
| `GET /api/orders/[ref]` | [`app/api/orders/[ref]/route.ts`](../../app/api/orders/[ref]/route.ts) | One order (public, phone masked). |
| `GET /api/orders/[ref]/stream` | [`app/api/orders/[ref]/stream/route.ts`](../../app/api/orders/[ref]/stream/route.ts) | Server-Sent Events: current order, then every change until a final status. 15 s heartbeat. |
| `POST /api/support` | [`app/api/support/route.ts`](../../app/api/support/route.ts) | Submit a support message. |
| `GET /api/health` | [`app/api/health/route.ts`](../../app/api/health/route.ts) | Host health check: 200 when Postgres and Redis answer within 3 s (or aren't configured), else 503. Body says only `ok`/`down` per check; details go to the log. |
| `PUT`/`POST /api/callbacks/mtn` | [`app/api/callbacks/mtn/route.ts`](../../app/api/callbacks/mtn/route.ts) | MTN MoMo callback. |
| `POST /api/callbacks/airtel` | [`app/api/callbacks/airtel/route.ts`](../../app/api/callbacks/airtel/route.ts) | Airtel Money callback. |
| `POST /api/callbacks/blink` | [`app/api/callbacks/blink/route.ts`](../../app/api/callbacks/blink/route.ts) | Blink (Svix-signed) Lightning callback. |

Request and response shapes are zod schemas in [`features/orders/order.contract.ts`](../../features/orders/order.contract.ts) and [`features/support/support.contract.ts`](../../features/support/support.contract.ts), shared by the client and the server. Every public order response goes through `toPublicOrder()`, which masks the phone number (`07•• ••• 456`).

## Background jobs

Web requests only validate, record and enqueue. Deferred work runs as jobs.

```mermaid
flowchart LR
    API["Web API<br/>(Next.js)"] -- enqueue --> Q[("Redis<br/>BullMQ queue 'orders'")]
    Q -- pick up --> W["Worker<br/>bun run worker"]
    W -- advance() --> DB[("Postgres")]
    W -- publish --> PS[("Redis pub/sub<br/>motc:order-updates")]
    PS --> API
    API -- SSE --> B[Browser]
```

- **Scheduler port:** `JobScheduler.schedule(job, delayMs)` ([`server/jobs/job-scheduler.ts`](../../server/jobs/job-scheduler.ts)).
  - `BullMqScheduler`: durable delayed jobs in Redis, 5 attempts with exponential backoff, completed jobs kept 24 h.
  - `InProcessScheduler`: `setTimeout` in the web process; used when `REDIS_URL` is unset. Jobs are lost on restart.
- **Worker:** [`worker/index.ts`](../../worker/index.ts) consumes the `orders` queue with concurrency 10 and shuts down gracefully on SIGINT/SIGTERM. Scale by running more copies; BullMQ gives each job to one worker. With Redis configured, **orders only progress while a worker is running**.
- **Job ids** are deterministic (`orderJobId()` in [`server/jobs/order-jobs.ts`](../../server/jobs/order-jobs.ts)): the same step for the same order is queued only once. Polls include their attempt number.
- **Steps are chained,** never scheduled all at once: the next step is queued only after the previous one commits.
- **Handler:** [`server/jobs/order-job-handler.ts`](../../server/jobs/order-job-handler.ts) runs a job; a step that no longer applies (`IllegalTransitionError` or 404) ends quietly instead of retrying forever.

| Job | Purpose |
|---|---|
| `expire-order` | Moves an unpaid order to `EXPIRED` when its quote runs out; no-op if it was paid. |
| `advance-order` | Applies one status change and chains the next. Drives the dev payment simulator. |
| `collect-momo`, `confirm-collection`, `pay-lightning` | Buy flow. |
| `watch-invoice`, `pay-momo`, `confirm-transfer` | Sell flow. |

## Providers

[`server/providers/index.ts`](../../server/providers/index.ts) turns configuration into concrete providers. Everything else depends only on the interfaces.

### Lightning

Interface [`LightningProvider`](../../server/providers/lightning/lightning-provider.ts): `createInvoice`, `getInvoiceStatus`, `payInvoice`, `getBalanceSats`.

| `LIGHTNING_PROVIDER` | Implementation | Use |
|---|---|---|
| `mock` (default) | `MockLightningProvider` | dev and tests |
| `blink` | `BlinkLightningProvider` (GraphQL) | staging (signet) or mainnet. Tags each sell invoice with the order ref as `externalId`, lower-cased (`motc-7kq2x9`) because Blink accepts only `^[a-z0-9_-]{1,100}$`. |
| `lnd` | `LndLightningProvider` (REST) | e.g. Polar regtest nodes |

Every implementation is wrapped in **`GuardedLightningProvider`**, which refuses payouts above `MAX_PAYOUT_SATS` and enforces the fee cap. Mainnet requires `LIGHTNING_LIVE=true`, and the config refuses a mainnet Blink URL with a non-mainnet network label. Lightning addresses are resolved to invoices by [`LightningAddressResolver`](../../server/providers/lightning/lightning-address.ts) (LNURL-pay), which checks the invoice's network prefix and amount. With `LNURL_ALLOW_HTTP=true` (refused on mainnet) it also accepts `name@localhost:port` over plain HTTP, which `bun run lnurl:dev` serves for buy testing on Polar.

### Mobile money

Interface [`MobileMoneyProvider`](../../server/providers/momo/mobile-money-provider.ts): `requestToPay`, `getCollectionStatus`, `transfer`, `getTransferStatus`.

| Network | Implementation | Products used |
|---|---|---|
| MTN | [`MtnMomoProvider`](../../server/providers/momo/mtn/mtn-momo-provider.ts) | Collection `requesttopay`, Disbursement `transfer`. Separate credentials per product. Request ids are UUIDs derived from the order ref, so a retry gets 409 instead of a second charge. |
| Airtel | [`AirtelMoneyProvider`](../../server/providers/momo/airtel/airtel-money-provider.ts) | USSD-push collection (`merchant/v1/payments`), disbursement (`standard/v1/disbursements`). |
| either | `MockMobileMoneyProvider` | dev and tests |

`MOMO_PROVIDER` (`mock` | `live`) sets the default; `MTN_PROVIDER` and `AIRTEL_PROVIDER` override it per network, and only a network set to `live` needs its credentials.

**Sandbox accounts:** a provider may set `sandbox: true`; `MtnMomoProvider` does when `MTN_TARGET_ENVIRONMENT=sandbox`. The MTN sandbox disbursement account can't be funded (it reports 0 or a negative balance), so for a sandbox account the treasury check doesn't read or judge its float, and `pay-momo` skips its float check. `mtnuganda` (production) is never a sandbox.

### Rates

[`server/rates/index.ts`](../../server/rates/index.ts) exposes one `RateProvider`, chosen by `RATE_PROVIDER` and shared per process:

- `coingecko` (default): [`CoinGeckoFxRateProvider`](../../server/rates/coingecko-fx-rate-provider.ts) computes BTC/UGX = BTC/USD from CoinGecko × USD/UGX from open.er-api.com, rounded to whole shillings. BTC/USD is cached for 30 s and USD/UGX for 1 h, with one request per feed at a time. If a refresh fails it reuses the last value for up to 5 min (BTC/USD) or 48 h (USD/UGX); after that it throws `RatesUnavailableError` (an `HttpError` 503), so `GET /api/rates` and `POST /api/quotes` fail closed.
- `mock`: `MockRateProvider`, a fixed 330,000,000 UGX/BTC.

A quote locks the rate it was created with, so a later rate change never affects an existing order. Fees are in [`core/trade/constants.ts`](../../core/trade/constants.ts): buy 350 bps (3.5%), sell 450 bps (4.5%).

## Provider callbacks

[`server/callbacks/`](../../server/callbacks/) runs one pipeline for every provider, with a `CallbackSource` strategy per provider ([`sources.ts`](../../server/callbacks/sources.ts)):

1. **Authenticate:** MTN and Airtel by a shared `?token=` (`MTN_CALLBACK_TOKEN`, `AIRTEL_CALLBACK_TOKEN`; unset = accept, sandbox only). Blink by Svix signature (`BLINK_WEBHOOK_SECRET`, required).
2. **Store** the raw event in `provider_events`. A unique `(provider, event_id)` makes redeliveries no-ops.
3. **Queue an immediate status query** through `PaymentWorkflow`. The callback's reported status is never trusted.
4. **Reply 200** quickly, so providers don't retry needlessly.

## Live order updates

`OrderService.advance()` publishes the public (masked) order on the `OrderEventBus` after every saved change.

- **In memory:** `InMemoryOrderEventBus`, a per-ref listener map. Single process only.
- **Redis:** `RedisOrderEventBus` publishes to the channel `motc:order-updates`. Each web instance subscribes once (lazily, so the worker never subscribes), validates each message with zod and relays it to its own open streams.

The SSE route subscribes **before** reading the current order, so no change can slip in between. See the [code walkthrough](../code-walkthrough.md#9-live-order-stream).

## Concurrency and idempotency

| Risk | Guard | Where |
|---|---|---|
| Quote used twice | One atomic `UPDATE quotes SET used_at = now() WHERE id = ? AND used_at IS NULL` | `DrizzleQuoteRepository.claim` |
| Double-submitted order | `Idempotency-Key` header with a unique column; a lost insert race returns the winning order | `OrderService.create`, `orders.idempotency_key` |
| Two writers on one order | `version` checked on every update; up to 3 retries that re-read and re-validate | `OrderService.advance` |
| Illegal status jump | Transition table throws before any write | `core/orders/transition.ts` |
| Duplicate job | Deterministic job ids | `orderJobId()` |
| Duplicate charge at MTN | Deterministic `X-Reference-Id`; 409 treated as "already submitted" | `MtnMomoProvider` |
| Duplicate Lightning payout | Payout invoice stored before paying; retries reuse it | `ln_payments`, `PaymentWorkflow.resolvePayout` |
| Duplicate callback | Unique `(provider, event_id)` | `provider_events` |
| No record of what happened | `order_events` row in the same transaction as each change | `DrizzleOrderRepository.update` |

## Security

- **Phone numbers:** AES-256-GCM encrypted at rest plus an HMAC for lookups ([`server/lib/msisdn-cipher.ts`](../../server/lib/msisdn-cipher.ts)), keyed by `MSISDN_ENCRYPTION_KEY`. Masked in every API response and every live event.
- **Ops console:** scrypt password hashes, TOTP second factor (secret encrypted with `ADMIN_SECRET`), signed session cookie `motc_admin` valid 8 h, account lockout. Pages call `requireAdmin()`; server actions call `authorizeAction()` and re-check the session and role on every call ([`server/admin/current-admin.ts`](../../server/admin/current-admin.ts)). Sign-in is disabled without `ADMIN_SECRET`.
- **Money safety:** payout cap, fee cap, mainnet opt-in (`LIGHTNING_LIVE`), trading circuit breaker in `app_settings`.
- **Site password (test deployments):** [`proxy.ts`](../../proxy.ts) requires HTTP Basic auth on every page and API when `SITE_PASSWORD` is set (any username; constant-time comparison). `/api/callbacks/*` and `/api/health` stay open. Unset = no password.
- **Callbacks:** authenticated, stored before use, never trusted for status.
- **Configuration** is validated with zod at first use ([`server/env.ts`](../../server/env.ts), [`server/providers/provider-config.ts`](../../server/providers/provider-config.ts)), so a missing credential fails loudly with a list of every problem.

## Configuration

All settings are environment variables; [`.env.example`](../../.env.example) documents each one. Local values go in `.env.local` (git-ignored).

| Group | Variables |
|---|---|
| Storage | `DATABASE_URL`, `MSISDN_ENCRYPTION_KEY`, `REDIS_URL` |
| Ops console | `ADMIN_SECRET` |
| Access | `SITE_PASSWORD` (optional: password on the whole site, for test deployments) |
| Simulation | `MOTC_SIMULATE_PAYMENTS` (defaults to on outside production when all providers are mocks) |
| Lightning | `LIGHTNING_PROVIDER`, `LIGHTNING_NETWORK`, `LIGHTNING_LIVE`, `MAX_PAYOUT_SATS`, `LIGHTNING_FEE_CAP_BPS`, `LIGHTNING_MIN_FEE_CAP_SATS`, `LNURL_ALLOW_HTTP`, `BLINK_*`, `LND_*` |
| Rates | `RATE_PROVIDER` (`coingecko` default, or `mock`) |
| Mobile money | `MOMO_PROVIDER`, `MTN_PROVIDER`, `AIRTEL_PROVIDER`, `MTN_*`, `AIRTEL_*` |
| Callbacks | `MTN_CALLBACK_URL`, `MTN_CALLBACK_TOKEN`, `AIRTEL_CALLBACK_TOKEN`, `BLINK_WEBHOOK_SECRET` |
| Tests | `TEST_DATABASE_URL`, `TEST_REDIS_URL`, `TEST_LND_*` (in `.env.test.local`) |

What each combination selects:

| Setting | Unset | Set |
|---|---|---|
| `DATABASE_URL` | in-memory repositories | Postgres repositories |
| `REDIS_URL` | in-process timers, in-memory event bus | BullMQ + worker, Redis pub/sub |
| `MTN_PROVIDER` / `AIRTEL_PROVIDER` | falls back to `MOMO_PROVIDER` (default `mock`) | `live` uses the real API |
| `LIGHTNING_PROVIDER` | `mock` | `blink` or `lnd` |

## Testing

[Vitest](https://vitest.dev), configured in [`vitest.config.mts`](../../vitest.config.mts).

| Command | Runs |
|---|---|
| `bun run test:unit` | Unit tests: core, services with in-memory adapters, providers against fetch stubs. No services needed. |
| `bun run test:integration` | `*.integration.test.ts` against real Postgres, Redis and LND (Polar regtest). Skipped when the `TEST_*` variables are unset. |
| `bun run typecheck`, `bun run lint` | TypeScript and ESLint. |

## Scripts

| Script | Does |
|---|---|
| `bun run services:up` / `services:down` | Start/stop Postgres (5433) and Redis (6380) in Docker |
| `bun run db:generate` / `db:migrate` / `db:studio` | Drizzle migrations and browser |
| `bun run worker` | Background job worker |
| `bun run mtn:sandbox` | Create MTN sandbox API users and keys (registers the `MTN_CALLBACK_URL` host) |
| `bun run polar:setup` | Fund Polar regtest nodes and open a channel |
| `bun run lnurl:dev` | Serve the Lightning address `bob@localhost:4040` that pays Polar bob (`TEST_LND_PAYER_*`), for testing buys. Needs `LNURL_ALLOW_HTTP=true`. |
| `bun run admin:create` | Create an ops console account (prints a one-time password and TOTP secret) |
