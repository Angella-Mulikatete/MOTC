# Payment flows

How an order moves money between MTN/Airtel Mobile Money and Lightning wallets. All steps live in [`server/payments/payment-workflow.ts`](../server/payments/payment-workflow.ts).

## Three rules every flow follows

1. **The money comes in first.** The desk never pays out until the user's payment is confirmed. A buy waits for the mobile money collection; a sell waits for the Lightning invoice to be paid.
2. **Only a status query moves an order.** The workflow asks the provider for the status. A callback (webhook) can make that query happen sooner, but its body is never trusted.
3. **One job per step, safe to repeat.** Each job re-reads the order and acts only if it is in the status that step expects. Duplicate or late jobs do nothing.

## Shared start

1. `POST /api/quotes` locks a rate: 90 seconds for a buy, 15 minutes for a sell.
2. `POST /api/orders` claims the quote, creates the order as `AWAITING_PAYMENT` and schedules an `expire-order` job for when the quote runs out.
3. The route calls `paymentWorkflow.start(order)`. In development with only mock providers, a scripted simulation runs instead ([`server/jobs/payment-simulation.ts`](../server/jobs/payment-simulation.ts)).

## Buy: MTN/Airtel → Lightning wallet

The user pays UGX from their mobile money wallet and receives sats at their Lightning address.

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant API as MOTC API
    participant W as Worker (jobs)
    participant M as MTN / Airtel
    participant L as Lightning provider
    U->>API: POST /api/orders (buy, Lightning address)
    API->>W: queue collect-momo
    W->>M: requesttopay (Collection)
    M-->>U: approval prompt on phone
    U->>M: approves with PIN
    loop confirm-collection, every 5 s
        W->>M: get collection status
    end
    Note over W: SUCCESSFUL → order FUNDED
    W->>L: resolve Lightning address → invoice
    W->>L: pay invoice (fee cap)
    Note over W: SUCCEEDED → order COMPLETED, preimage stored
```

| Job | What it does | Outcomes |
|---|---|---|
| `collect-momo` | Sends the collection request (MTN `requesttopay`) to the user's phone. Saves a `momo_transactions` row with `direction = collect`. | Always schedules `confirm-collection`. |
| `confirm-collection` | Polls the collection status every 5 s. | **PENDING:** poll again, until quote expiry + 10 min grace. **FAILED:** order → `FAILED` (e.g. the user rejected the prompt). **SUCCESSFUL:** order → `FUNDED`, or `NEEDS_REVIEW` if the order had already expired. |
| `pay-lightning` | Order → `PAYING_OUT`. Resolves the Lightning address into an invoice for the quoted sats (once, stored in `ln_payments`), then pays it with a fee cap of max(10 sats, 0.5%). | **SUCCEEDED / ALREADY_PAID:** order → `COMPLETED`, preimage stored. **PENDING:** retry with the same invoice, up to 120 times. **FAILED, bad address or over the limit:** `NEEDS_REVIEW`. |

## Sell: Lightning wallet → MTN/Airtel

The user pays sats from their Lightning wallet and receives UGX on their phone.

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant API as MOTC API
    participant W as Worker (jobs)
    participant L as Lightning provider
    participant M as MTN / Airtel
    U->>API: POST /api/orders (sell)
    API->>L: create invoice for the quoted sats
    API-->>U: invoice (QR / lightning: link)
    U->>L: pays invoice from their wallet
    loop watch-invoice
        W->>L: get invoice status
    end
    Note over W: PAID → order FUNDED
    W->>M: transfer (Disbursement) to user's phone
    loop confirm-transfer, every 5 s
        W->>M: get transfer status
    end
    Note over W: SUCCESSFUL → order COMPLETED
```

| Job | What it does | Outcomes |
|---|---|---|
| (order creation) | The desk creates a Lightning invoice for the quoted sats inside the request, expiring with the quote. | The user pays it from any wallet. |
| `watch-invoice` | Polls the invoice status. | **PENDING:** poll again, within the grace period. **PAID:** order → `FUNDED`, or `NEEDS_REVIEW` if the order had already expired. |
| `pay-momo` | Order → `PAYING_OUT`. Sends the disbursement (MTN `transfer`) to the user's phone. If a payout row already exists, it is not sent again. Before a first send (or a retry after a failure) it checks the payout account balance covers the amount, except on a sandbox account (MTN `sandbox`), whose balance is meaningless. | **Balance too low:** `NEEDS_REVIEW`. Otherwise schedules `confirm-transfer`. |
| `confirm-transfer` | Polls the transfer status. | **SUCCESSFUL:** order → `COMPLETED`. **FAILED:** `NEEDS_REVIEW` (the desk holds the sats; ops refunds or retries). **PENDING:** poll again, up to 120 times, then `NEEDS_REVIEW`. |

## Order statuses

Defined in [`core/orders/status.ts`](../core/orders/status.ts). Any other move throws `IllegalTransitionError`, which the job handler treats as "this step no longer applies".

```mermaid
stateDiagram-v2
    [*] --> QUOTED
    QUOTED --> AWAITING_PAYMENT
    QUOTED --> EXPIRED
    AWAITING_PAYMENT --> FUNDED : money in
    AWAITING_PAYMENT --> EXPIRED : quote ran out
    AWAITING_PAYMENT --> FAILED : collection rejected
    AWAITING_PAYMENT --> NEEDS_REVIEW
    FUNDED --> PAYING_OUT
    FUNDED --> NEEDS_REVIEW
    PAYING_OUT --> COMPLETED : payout confirmed
    PAYING_OUT --> NEEDS_REVIEW : payout failed
    EXPIRED --> NEEDS_REVIEW : paid late
    NEEDS_REVIEW --> PAYING_OUT : ops retries payout
    NEEDS_REVIEW --> REFUNDED : ops refunds
    NEEDS_REVIEW --> FAILED : ops marks failed
    COMPLETED --> [*]
    FAILED --> [*]
    REFUNDED --> [*]
```

Users see a simpler **stage** for each status ([`core/orders/stage.ts`](../core/orders/stage.ts)):

| Status | Stage shown to the user |
|---|---|
| `QUOTED`, `AWAITING_PAYMENT` | pending |
| `FUNDED`, `PAYING_OUT` | confirming |
| `COMPLETED` | completed |
| `EXPIRED` | expired |
| `FAILED`, `NEEDS_REVIEW` | attention |
| `REFUNDED` | refunded |

## Provider callbacks

Providers can notify MOTC when a payment changes. The callback only makes the next status query happen immediately; polling continues regardless, so everything still works without callbacks.

| Route | Provider | Authentication | Identifies the order by |
|---|---|---|---|
| `PUT`/`POST /api/callbacks/mtn` | MTN MoMo | `?token=` matching `MTN_CALLBACK_TOKEN` | `externalId` (our order ref) |
| `POST /api/callbacks/airtel` | Airtel Money | `?token=` matching `AIRTEL_CALLBACK_TOKEN` | `transaction.id` (our ref) |
| `POST /api/callbacks/blink` | Blink (Lightning) | Svix signature with `BLINK_WEBHOOK_SECRET` | invoice `paymentHash` |

Pipeline ([`server/callbacks/callback-handler.ts`](../server/callbacks/callback-handler.ts)): authenticate → store the raw event in `provider_events` (duplicates are ignored) → queue an immediate status query → reply `200` fast.

- Mobile money callbacks call `PaymentWorkflow.onMomoCallback(ref)`, which queues `confirm-collection` (buy) or `confirm-transfer` (sell).
- Lightning callbacks call `onLightningCallback(ref)`, which queues `watch-invoice`.
- Callback-triggered queries use attempt `0` (regular polls start at 1), so repeated callbacks dedupe and never start a second polling chain.

## Ops actions on orders in review

Operators act on `NEEDS_REVIEW` orders from the ops console ([`server/admin/admin-actions.ts`](../server/admin/admin-actions.ts)). Each action needs the `operator` role and a written reason of at least 5 characters, and is recorded in `order_events` with `actor = admin:<email>`.

| Action | Effect |
|---|---|
| Retry payout | Order → `PAYING_OUT` and queues `pay-lightning` (buy) or `pay-momo` (sell) again. |
| Mark refunded | Order → `REFUNDED`. The refund itself happens outside the app. |
| Mark failed | Order → `FAILED`. |
| Pause buying / selling | No new quotes for that side until resumed (`POST /api/quotes` returns 503). |

## Guards against paying twice

| Guard | How it works |
|---|---|
| MTN request ids | Each request id is a UUID derived from the order ref, so resending gets HTTP 409 instead of a second charge. Verified in the MTN sandbox. |
| Job ids | Jobs are named `step-ref-attempt`, so scheduling the same step twice queues it only once. |
| One invoice per payout | The Lightning payout invoice is stored once and every retry reuses it. |
| Payout limits | `MAX_PAYOUT_SATS` caps a single payout; fees are capped at max(`LIGHTNING_MIN_FEE_CAP_SATS`, amount × `LIGHTNING_FEE_CAP_BPS`). Mainnet needs `LIGHTNING_LIVE=true`. |
| Late payments | Money that arrives after the quote expired goes to review instead of being honoured at a stale rate. |
| Callbacks | Never trusted; only queue a status query. Stored with a unique `(provider, event_id)`. |

## Known gaps

- **No automatic refunds.** Anything in `NEEDS_REVIEW` waits for an operator.
- **The live order stream closes at `EXPIRED`.** A late payment that moves an expired order to `NEEDS_REVIEW` is only visible to the user after a page reload. See [Frontend architecture](architecture/frontend.md#live-order-updates).
- **Simultaneous double submit.** Two identical `POST /api/orders` requests (same `Idempotency-Key` and quote) arriving at the same instant: the second gets `409 This quote was already used` instead of the first order. Only one order and one prompt are ever created.
