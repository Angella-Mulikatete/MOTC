# Database

MOTC stores everything in PostgreSQL 17 through [Drizzle ORM](https://orm.drizzle.team). There are 10 tables. Everything hangs off `orders`: one order per quote, one history row per status change, and one row for each money leg the order moves.

- **Schema source:** [`server/db/schema/`](../server/db/schema/), one file per table.
- **Migrations:** [`server/db/migrations/`](../server/db/migrations/). Generate with `bun run db:generate` and apply with `bun run db:migrate`.
- **Column naming:** TypeScript uses camelCase (`quoteId`). Drizzle maps it to snake_case in Postgres (`quote_id`) through `casing: "snake_case"` in [`server/db/client.ts`](../server/db/client.ts).
- **Without a database:** when `DATABASE_URL` is unset, the app uses in-memory repositories instead. See [Repositories](#repositories).

## Entity relationship diagram

Solid lines are foreign keys that Postgres enforces. Dotted lines are links by a text value that Postgres does not enforce (see [Design choices](#design-choices)).

```mermaid
erDiagram
    quotes ||--o| orders : "claimed by"
    orders ||--|{ order_events : "status history"
    orders ||--o| ln_invoices : "sell: invoice user pays"
    orders ||--o| ln_payments : "buy: sats payout"
    orders ||--o{ momo_transactions : "MoMo collect / payout"
    orders ||..o{ provider_events : "order_ref (text)"
    orders ||..o{ support_messages : "order_ref (text)"
    admin_users ||..o{ order_events : "actor = admin:email"
    admin_users ||..o{ app_settings : "updated_by"

    quotes {
        uuid id PK
        side side
        bigint amount_ugx
        bigint amount_sats
        bigint rate_ugx_per_btc
        int fee_bps
        bigint fee_ugx
        bigint you_pay
        bigint you_receive
        timestamptz expires_at
        timestamptz used_at "null until claimed"
    }
    orders {
        uuid id PK
        text ref UK "MOTC-7KQ2X9"
        uuid quote_id FK "unique"
        side side
        order_status status
        network network
        text msisdn_enc "AES-GCM"
        text msisdn_hash "HMAC"
        text lightning_address
        text preimage
        text idempotency_key UK
        int version "optimistic lock"
        timestamptz updated_at
    }
    order_events {
        bigserial id PK
        uuid order_id FK
        order_status from_status
        order_status to_status
        text actor "system or admin:email"
        text reason
        timestamptz at
    }
    ln_invoices {
        uuid id PK
        uuid order_id FK "unique"
        text bolt11
        text payment_hash UK
        bigint amount_sats
        timestamptz expires_at
        timestamptz settled_at
    }
    ln_payments {
        uuid id PK
        uuid order_id FK "unique"
        text bolt11
        text payment_hash UK
        bigint amount_sats
        bigint fee_sats
        text preimage
        ln_payment_status status
        int attempts
        text last_error
    }
    momo_transactions {
        uuid id PK
        uuid order_id FK
        momo_direction direction "collect or payout"
        network network
        text provider_ref UK
        bigint amount_ugx
        momo_status status
        text provider_tx_id
        text reason
    }
    provider_events {
        uuid id PK
        webhook_provider provider
        text event_id "unique with provider"
        jsonb payload
        text order_ref
        timestamptz received_at
        timestamptz processed_at
    }
    support_messages {
        uuid id PK
        text name
        text order_ref
        text message
        support_status status
    }
    admin_users {
        uuid id PK
        text email UK
        text name
        admin_role role
        text password_hash "scrypt"
        text totp_secret_enc
        bool active
        int failed_logins
        timestamptz locked_until
    }
    app_settings {
        text key PK
        jsonb value
        text updated_by
        timestamptz updated_at
    }
```

## Which rows an order creates

Both directions share the same tables, but each fills a different set.

| Table | Buy (user pays UGX, gets sats) | Sell (user pays sats, gets UGX) |
|---|---|---|
| `quotes` | 1, claimed by the order | 1, claimed by the order |
| `orders` | 1, with a Lightning address | 1, no Lightning address |
| `momo_transactions` | 1, `direction = collect` | 1, `direction = payout` |
| `ln_payments` | 1, the payout to the address | none |
| `ln_invoices` | none | 1, created with the order |
| `order_events` | 1 per status change | 1 per status change |

## Tables

### Core

#### `quotes`
A locked price. Never edited after creation, except for `used_at`. Source: [`quotes.ts`](../server/db/schema/quotes.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | quote id |
| `side` | enum `side` | `buy`, `sell` |
| `amount_ugx`, `amount_sats` | bigint | value in both units |
| `rate_ugx_per_btc` | bigint | price at quote time |
| `fee_bps`, `fee_ugx` | int, bigint | fee rate (basis points) and amount |
| `you_pay`, `you_receive` | bigint | UGX then sats on a buy; sats then UGX on a sell |
| `created_at`, `expires_at` | timestamptz | buy quotes live 90 s, sell quotes 15 min |
| `used_at` | timestamptz | `null` = free. Set by one atomic `UPDATE … WHERE used_at IS NULL`. |

#### `orders`
The centre of the schema. Every other order table points here. Source: [`orders.ts`](../server/db/schema/orders.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | internal id used by foreign keys |
| `ref` **UK** | text | public reference, e.g. `MOTC-7KQ2X9` |
| `quote_id` **FK UK** | uuid | → `quotes.id`. Unique: one order per quote. |
| `side`, `status`, `network` | enums | `status` follows the state machine in [`core/orders/status.ts`](../core/orders/status.ts) |
| `msisdn_enc` | text | phone number, AES-256-GCM encrypted |
| `msisdn_hash` | text | HMAC of the phone number, for lookups without decrypting (indexed) |
| `lightning_address` | text | buy only |
| `preimage` | text | proof the buy payout was paid |
| `idempotency_key` **UK** | text | one order per `Idempotency-Key` header |
| `version` | int | optimistic lock, incremented on every update |
| `created_at`, `updated_at` | timestamptz | |

Indexes: `msisdn_hash`, `status`.

#### `order_events`
Append-only audit trail, written in the same transaction as each status change. Source: [`order-events.ts`](../server/db/schema/order-events.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | bigserial | |
| `order_id` **FK** | uuid | → `orders.id` |
| `from_status`, `to_status` | enum `order_status` | the move |
| `actor` | text | `system` (default) or `admin:<email>` |
| `reason` | text | e.g. "Mobile money collection confirmed" |
| `at` | timestamptz | |

Index: `(order_id, at)`, for one order's timeline.

> Not to be confused with [`server/orders/order-events.ts`](../server/orders/order-events.ts), the in-memory/Redis **live event bus**, which stores nothing.

### Money legs

#### `ln_invoices` (sell)
The Lightning invoice the user pays. Inserted in the same transaction as the order. Source: [`ln-invoices.ts`](../server/db/schema/ln-invoices.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `order_id` **FK UK** | uuid | → `orders.id`, one per order |
| `bolt11` | text | the invoice string shown as a QR code |
| `payment_hash` **UK** | text | callbacks match on this, never on the amount |
| `amount_sats` | bigint | |
| `expires_at` | timestamptz | same moment as the quote |
| `settled_at` | timestamptz | set when paid |

#### `ln_payments` (buy)
The sats payout. Stored **before** paying, so a retry pays the same invoice instead of a new one. Source: [`ln-payments.ts`](../server/db/schema/ln-payments.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `order_id` **FK UK** | uuid | → `orders.id`, one payout per order |
| `bolt11` | text | invoice fetched from the user's Lightning address |
| `payment_hash` **UK** | text | |
| `amount_sats`, `fee_sats` | bigint | payout and routing fee |
| `preimage` | text | proof of payment |
| `status` | enum | `PENDING`, `SUCCEEDED`, `FAILED` |
| `attempts`, `last_error` | int, text | retry tracking |
| `created_at`, `updated_at` | timestamptz | |

#### `momo_transactions` (buy and sell)
One row per MTN or Airtel request. The provider reference is derived from the order ref, so a retry reuses the row. Source: [`momo-transactions.ts`](../server/db/schema/momo-transactions.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `order_id` **FK** | uuid | → `orders.id` (indexed) |
| `direction` | enum | `collect` (buy), `payout` (sell) |
| `network` | enum | `mtn`, `airtel` |
| `provider_ref` **UK** | text | e.g. the MTN `X-Reference-Id` |
| `amount_ugx` | bigint | |
| `status` | enum | `PENDING`, `SUCCESSFUL`, `FAILED` |
| `provider_tx_id` | text | the network's own id, for reconciliation |
| `reason` | text | failure reason from the network |
| `created_at`, `updated_at` | timestamptz | |

### Operations

#### `provider_events`
Raw provider callbacks (webhooks), stored before anything acts on them. Source: [`provider-events.ts`](../server/db/schema/provider-events.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `provider` | enum | `mtn`, `airtel`, `blink` |
| `event_id` | text | unique together with `provider`: redeliveries are ignored |
| `payload` | jsonb | the body as received |
| `order_ref` | text | matching order, once known (indexed) |
| `received_at`, `processed_at` | timestamptz | |

#### `support_messages`
Messages from the support form. Source: [`support-messages.ts`](../server/db/schema/support-messages.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `name`, `message` | text | |
| `order_ref` | text | optional, typed by the user |
| `status` | enum | `new`, `resolved` |
| `created_at` | timestamptz | |

#### `admin_users`
Ops console accounts: email, password and TOTP. Source: [`admin-users.ts`](../server/db/schema/admin-users.ts).

| Column | Type | Notes |
|---|---|---|
| `id` **PK** | uuid | |
| `email` **UK** | text | also the value used in `actor` and `updated_by` |
| `name`, `role` | text, enum | role: `viewer`, `operator` |
| `password_hash` | text | scrypt |
| `totp_secret_enc` | text | encrypted with `ADMIN_SECRET` |
| `active`, `failed_logins`, `locked_until` | bool, int, timestamptz | lockout after 5 failed sign-ins, for 15 min |
| `last_login_at`, `created_at` | timestamptz | |

#### `app_settings`
Switches ops can change without a deploy, such as pausing buys or sells. Source: [`app-settings.ts`](../server/db/schema/app-settings.ts).

| Column | Type | Notes |
|---|---|---|
| `key` **PK** | text | setting name, e.g. the trading status |
| `value` | jsonb | any shape |
| `updated_by` | text | `admin:<email>` |
| `updated_at` | timestamptz | |

## Enums

Defined in [`server/db/schema/enums.ts`](../server/db/schema/enums.ts) and the table files. `side`, `network` and `order_status` are built from the same lists the TypeScript code uses, so the database and the code cannot disagree.

| Enum | Values |
|---|---|
| `side` | `buy`, `sell` |
| `network` | `mtn`, `airtel` |
| `order_status` | `QUOTED`, `AWAITING_PAYMENT`, `FUNDED`, `PAYING_OUT`, `COMPLETED`, `EXPIRED`, `FAILED`, `NEEDS_REVIEW`, `REFUNDED` |
| `momo_direction` | `collect`, `payout` |
| `momo_status` | `PENDING`, `SUCCESSFUL`, `FAILED` |
| `ln_payment_status` | `PENDING`, `SUCCEEDED`, `FAILED` |
| `webhook_provider` | `mtn`, `airtel`, `blink` |
| `support_status` | `new`, `resolved` |
| `admin_role` | `viewer`, `operator` |

## Design choices

- **Two ids per order.** `id` (uuid) links tables internally. `ref` is what customers and support see, so the public reference can be shown anywhere without exposing internal keys.
- **Uniqueness does the safety work.** Unique `quote_id`, `idempotency_key`, `provider_ref`, `payment_hash` and `(provider, event_id)` stop a second order, charge, payout or callback at the database level, even if application code races.
- **Text links where a foreign key would hurt.** `provider_events.order_ref` and `support_messages.order_ref` are plain text. A callback or a support message must be saved even when its ref is wrong or unknown, and a foreign key would reject exactly the rows that need keeping.
- **Whole numbers only.** All amounts are `bigint` whole UGX or whole sats. No decimals means no rounding drift in money columns.
- **No plain phone numbers.** Only the encrypted number and its HMAC are stored. Support can find a customer's orders by hashing the number they give, without decrypting every row.
- **Optimistic locking.** `orders.version` must match on every update. See [Backend architecture: concurrency](architecture/backend.md#concurrency-and-idempotency).

## Repositories

Each table group is accessed through a repository interface, so services never write SQL and tests run without a database. [`server/db/repositories/index.ts`](../server/db/repositories/index.ts) picks the implementation:

| Interface | In-memory (no `DATABASE_URL`) | Postgres |
|---|---|---|
| `QuoteRepository` | `InMemoryQuoteRepository` | `DrizzleQuoteRepository` |
| `OrderRepository` | `InMemoryOrderRepository` | `DrizzleOrderRepository` |
| `PaymentRecordRepository` | `InMemoryPaymentRecordRepository` | `DrizzlePaymentRecordRepository` |
| `ProviderEventRepository` | `InMemoryProviderEventRepository` | `DrizzleProviderEventRepository` |
| `SupportRepository` | `InMemorySupportRepository` | `DrizzleSupportRepository` |
| `AdminUserRepository` | `InMemoryAdminUserRepository` | `DrizzleAdminUserRepository` |
| `SettingsRepository` | `InMemorySettingsRepository` | `DrizzleSettingsRepository` |

Contract test suites (for example [`order-repository.contract.ts`](../server/orders/order-repository.contract.ts)) run the same tests against both implementations.

## Local database

```bash
bun run services:up    # Postgres on localhost:5433 and Redis on localhost:6380 (docker-compose.yml)
bun run db:migrate     # apply migrations
bun run db:studio      # browse the data
```
