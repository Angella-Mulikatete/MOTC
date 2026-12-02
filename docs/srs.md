# Software Requirements Specification: MOTC Uganda

| | |
|---|---|
| **Product** | MOTC Uganda: Bitcoin OTC desk over Lightning and mobile money |
| **Document status** | Draft 1. Derived from the implemented system (commit `7615d93`); requirements without a confirmed stakeholder decision are marked **TBD** and listed in [Appendix B](#appendix-b-open-questions). |
| **Last updated** | 2026-11-25 |
| **Structure** | Based on ISO/IEC/IEEE 29148 |

## 1. Introduction

### 1.1 Purpose
This document states what MOTC Uganda must do and the qualities it must have. It is the reference for product, design, engineering, QA and operations, and the baseline against which changes are agreed.

### 1.2 Scope
MOTC lets people in Uganda:
- **buy** bitcoin (sats) by paying Uganda shillings from MTN Mobile Money or Airtel Money and receiving the sats at their Lightning address;
- **sell** sats by paying a Lightning invoice and receiving shillings on their mobile money number;
- track each order live;
- learn about Bitcoin through guides and a quiz.

An internal ops console lets staff monitor orders, resolve exceptions and pause trading.

**Out of scope for v1:** customer accounts and login, custody of customer funds, on-chain bitcoin transactions, currencies other than UGX, countries other than Uganda, automatic refunds.

### 1.3 Definitions

| Term | Meaning |
|---|---|
| **sats** | Satoshis; 1 BTC = 100,000,000 sats |
| **Lightning** | Bitcoin's Layer 2 payment network for instant, low-fee payments |
| **Lightning address** | An email-like address (`name@wallet.com`) that resolves to a Lightning invoice via LNURL-pay |
| **Invoice (BOLT11)** | A Lightning payment request for an exact amount, with an expiry |
| **Preimage** | Secret revealed when a Lightning payment succeeds; proof of payment |
| **Mobile money (MoMo)** | MTN Mobile Money or Airtel Money wallets tied to a phone number (MSISDN) |
| **Collection** | Pulling money from a customer's mobile money wallet after they approve a prompt |
| **Disbursement** | Sending money to a customer's mobile money wallet |
| **Quote** | A locked price for a specific amount, valid for a limited time |
| **Order** | One buy or sell transaction, identified by a reference such as `MOTC-7KQ2X9` |
| **bps** | Basis points; 100 bps = 1% |
| **Operator / Viewer** | Ops console roles: operators can act on orders, viewers can only look |

### 1.4 References
- [System overview](architecture/overview.md), [Backend architecture](architecture/backend.md), [Frontend architecture](architecture/frontend.md)
- [Payment flows](payment-flows.md), [Database](database.md)
- MTN MoMo Open API (Collection, Disbursement): momodeveloper.mtn.com
- Airtel Africa Open API: developers.airtel.africa
- Blink API: dev.blink.sv; LNURL-pay (LUD-06, LUD-16)

### 1.5 Requirement conventions
Each requirement has an id, a statement using **shall**, and a status:

| Status | Meaning |
|---|---|
| ✅ Implemented | Built and covered by the current code |
| 🟡 Partial | Built in part, with mocks, or not yet verified against the real provider |
| ⬜ Planned | Agreed or implied but not built |
| ❓ TBD | Needs a stakeholder decision ([Appendix B](#appendix-b-open-questions)) |

## 2. Overall description

### 2.1 Product perspective
MOTC is a standalone web application: a Next.js web app and API, a background worker, PostgreSQL and Redis. It integrates with MTN and Airtel mobile money APIs and a Lightning node provider (Blink or LND). See the [context diagram](architecture/overview.md#system-context).

### 2.2 User classes

| User | Description | Access |
|---|---|---|
| **Customer** | Member of the public in Uganda with a mobile money wallet and, for buys, a Lightning wallet. Mostly on a phone, possibly on a slow connection. | Public site, no account |
| **Ops operator** | MOTC staff who resolve orders in review and control trading | `/admin`, role `operator` |
| **Ops viewer** | MOTC staff who monitor orders but cannot change them | `/admin`, role `viewer` |
| **Mobile money / Lightning providers** | External systems that move money and send callbacks | API and callback endpoints |

### 2.3 Operating environment
- Customers: current mobile and desktop browsers. Mobile-first layout down to about 360 px wide.
- Server: Node.js (Next.js 16) and Bun (worker), PostgreSQL 17, Redis 7.

### 2.4 Constraints
- Amounts are whole UGX and whole sats; no fractional units are stored.
- The desk must never pay out before the customer's payment is confirmed by the provider.
- MTN sandbox only accepts EUR; production uses UGX with target environment `mtnuganda`.
- No customer accounts in v1, so order history is per device.

### 2.5 Assumptions and dependencies
- MTN and Airtel API credentials and approval for Collection and Disbursement products in Uganda.
- A funded Lightning node or Blink wallet with outbound liquidity for buy payouts.
- Public market data: CoinGecko (BTC/USD) and open.er-api.com (USD/UGX). Free tiers, no keys, no SLA.
- Customers have a Lightning wallet that supports Lightning addresses (buy) or paying BOLT11 invoices (sell).

## 3. Functional requirements

### 3.1 Rates (RATE)

| ID | Requirement | Status |
|---|---|---|
| RATE-1 | The system shall show the current BTC/UGX rate on every customer page header and refresh it at least every 15 seconds. | ✅ |
| RATE-2 | The rate shall come from a live market source. | ✅ BTC/USD (CoinGecko, refreshed every 30 s) × USD/UGX (open.er-api.com, refreshed hourly). No desk spread beyond the published fees. |
| RATE-4 | When no recent rate is available, the system shall stop showing rates and refuse new quotes (HTTP 503) rather than price on stale data. A failed refresh may reuse the last value for up to 5 minutes (BTC/USD) or 48 hours (USD/UGX). | ✅ |
| RATE-3 | The system shall publish the buy and sell fees with the rate (`GET /api/rates`). | ✅ |

### 3.2 Quotes (QUO)

| ID | Requirement | Status |
|---|---|---|
| QUO-1 | The customer shall enter an amount in either UGX or sats and see, before confirming, what they will pay, the fee and what they will receive. | ✅ |
| QUO-2 | The system shall lock the price in a quote when the customer confirms. A buy quote shall be valid for 90 seconds and a sell quote for 15 minutes. | ✅ |
| QUO-3 | A quote shall be usable for at most one order, even under concurrent requests. | ✅ |
| QUO-4 | Using an unknown, expired or already used quote shall be rejected with a clear message (not found / "This quote has expired. Please re-quote." / "already used"). | ✅ |
| QUO-5 | Amounts shall be positive whole numbers. | ✅ |
| QUO-6 | The system shall enforce minimum and maximum order amounts per side. | ❓ No limits beyond the payout cap (OPS-9) exist. |
| QUO-7 | No new quotes shall be issued for a side that ops has paused; the customer sees "Buying/Selling is temporarily unavailable". | ✅ |

### 3.3 Placing an order (ORD)

| ID | Requirement | Status |
|---|---|---|
| ORD-1 | The customer shall choose the mobile money network (MTN or Airtel) and enter a Ugandan mobile number (`07XXXXXXXX`, `+2567…` or `2567…`). | ✅ |
| ORD-2 | For a buy, the customer shall enter a Lightning address; it shall be required and format-checked. `name@localhost:port` addresses are accepted only when `LNURL_ALLOW_HTTP=true` (regtest testing; refused on mainnet). | ✅ |
| ORD-3 | Submitting the same order attempt more than once (double tap, network retry) shall create at most one order. | ✅ Via `Idempotency-Key`. A simultaneous identical double submit can show a "quote already used" message to the second request; only one order is created. |
| ORD-4 | Each order shall get a short public reference (`MOTC-` + 6 characters, no easily confused characters) shown to the customer with a copy button. | ✅ |
| ORD-5 | After placing an order, the customer shall be taken to its live status page. | ✅ |
| ORD-6 | The default network shall follow the customer's saved preference. | ✅ |

### 3.4 Buy flow (BUY)

| ID | Requirement | Status |
|---|---|---|
| BUY-1 | The system shall send a mobile money payment prompt to the customer's phone for the quoted UGX amount. | 🟡 MTN verified in sandbox; Airtel built, not yet tested against UAT. |
| BUY-2 | The order page shall tell the customer to approve the prompt and show the time left on the quote. | ✅ |
| BUY-3 | The system shall confirm the collection with the provider before paying out. | ✅ |
| BUY-4 | If the customer rejects or the collection fails, the order shall be marked failed. | ✅ |
| BUY-5 | After confirmation, the system shall pay the quoted sats to the customer's Lightning address within a routing-fee cap of max(10 sats, 0.5%). | ✅ |
| BUY-6 | On success the order shall complete and show the payment preimage as proof. | ✅ |
| BUY-7 | A payout that is pending shall be retried with the same invoice; one that fails or exceeds limits shall go to review. | ✅ |

### 3.5 Sell flow (SELL)

| ID | Requirement | Status |
|---|---|---|
| SELL-1 | The system shall create a Lightning invoice for the quoted sats that expires with the quote. | ✅ |
| SELL-2 | The order page shall show the invoice as a QR code, a copyable string and a wallet link, with a countdown. | ✅ |
| SELL-3 | The system shall detect payment by the invoice's payment hash, never by amount. | ✅ |
| SELL-4 | After payment, the system shall send the quoted UGX to the customer's mobile money number. | 🟡 MTN Disbursement verified in sandbox; Airtel not yet tested. |
| SELL-5 | The system shall confirm the transfer with the provider before completing the order. | ✅ |
| SELL-6 | A failed or long-unconfirmed transfer shall go to review; the desk keeps the sats until resolved. | ✅ |

### 3.6 Order lifecycle and tracking (TRK)

| ID | Requirement | Status |
|---|---|---|
| TRK-1 | Orders shall follow the defined statuses and transitions ([Payment flows](payment-flows.md#order-statuses)); any other change shall be rejected. | ✅ |
| TRK-2 | Customers shall see a simple stage: pending, confirming, completed, expired, attention, refunded. | ✅ |
| TRK-3 | The order page shall update live, without reloading, within seconds of a status change. | ✅ SSE with a 3 s polling fallback. |
| TRK-4 | An unpaid order shall expire when its quote expires. | ✅ |
| TRK-5 | A payment that arrives after expiry shall not be honoured automatically; it shall go to review. | ✅ |
| TRK-6 | The customer shall be shown a live update when a late payment moves an expired order to review. | ⬜ Currently needs a page reload. |
| TRK-7 | Orders needing attention shall link the customer to support with the order reference filled in. | ✅ |
| TRK-8 | The customer shall be notified when an order completes (`orderAlerts` preference). | ⬜ Preference exists; notification not built. |

### 3.7 Order history (HIS)

| ID | Requirement | Status |
|---|---|---|
| HIS-1 | The device shall remember the customer's orders (up to 50) and list them under "My orders" with current status. | ✅ |
| HIS-2 | "My orders" shall show totals bought and sold from completed orders only. | ✅ |
| HIS-3 | The customer shall be able to turn history saving off and clear it (with confirmation). | ✅ |
| HIS-4 | The customer shall be able to hide amounts on "My orders". | ✅ |

### 3.8 Support (SUP)

| ID | Requirement | Status |
|---|---|---|
| SUP-1 | The customer shall be able to send a support message with name (2–80 characters), optional order reference and message (10–2,000 characters). | ✅ |
| SUP-2 | Support messages shall be stored for staff with status new/resolved. | 🟡 Stored; no staff screen to read or resolve them yet. |
| SUP-3 | The support page shall show FAQs and a safety warning about never sharing a PIN or seed phrase. | ✅ |

### 3.9 Education and settings (EDU, SET)

| ID | Requirement | Status |
|---|---|---|
| EDU-1 | The site shall explain buying and selling step by step (home walkthrough and guide). | ✅ |
| EDU-2 | The site shall offer a quiz of 5 lessons with 3 questions each, XP, streaks, a 50/50 lifeline and levels, saving progress on the device. | ✅ |
| SET-1 | The customer shall choose dark, light or system theme; the choice shall apply before first paint. | ✅ |
| SET-2 | Settings shall show legal information: privacy, terms, fees and refunds, risk notice. | 🟡 Placeholder copy; final legal text TBD. |

### 3.10 Ops console (OPS)

| ID | Requirement | Status |
|---|---|---|
| OPS-1 | Staff shall sign in with email, password and an authenticator (TOTP) code. | ✅ |
| OPS-2 | An account shall lock for 15 minutes after 5 failed sign-ins; error messages shall not reveal which factor was wrong. | ✅ |
| OPS-3 | Sessions shall expire after 8 hours. | ✅ |
| OPS-4 | Staff shall see orders that need review, orders stuck for over 15 minutes, and all orders, and search by reference. | ✅ |
| OPS-5 | Staff shall see an order's full detail: amounts, rate, fee, masked phone, payment legs, audit trail and raw provider callbacks. | ✅ |
| OPS-6 | Operators shall be able to retry a payout, mark an order refunded, or mark it failed, each with a written reason (5+ characters) recorded in the audit trail. | ✅ |
| OPS-7 | Viewers shall not be able to take any action; every action shall be re-authorised on the server. | ✅ |
| OPS-8 | Operators shall be able to pause and resume buying and selling separately, with a reason, showing who paused and when. | ✅ |
| OPS-9 | The system shall refuse any single Lightning payout above a configured cap (default 100,000 sats) and send it to review. | ✅ |
| OPS-10 | Staff shall see the Lightning float balance. | ✅ |
| OPS-11 | Refunds shall be executed from the console. | ⬜ "Mark refunded" only records a refund done outside the app. |
| OPS-12 | Staff accounts shall be created by an administrator. | 🟡 Command-line script (`bun run admin:create`); no UI. |

### 3.11 Provider callbacks (CB)

| ID | Requirement | Status |
|---|---|---|
| CB-1 | The system shall accept payment callbacks from MTN, Airtel and Blink and use them only to trigger an immediate status check. | ✅ |
| CB-2 | Callbacks shall be authenticated (shared token for MTN/Airtel, Svix signature for Blink). | ✅ (token optional in sandbox) |
| CB-3 | Every callback shall be stored before processing, and repeated deliveries shall be ignored. | ✅ |
| CB-4 | The system shall work correctly with no callbacks at all, by polling. | ✅ |

## 4. Business rules

| ID | Rule | Value | Source |
|---|---|---|---|
| BR-1 | Buy fee | 350 bps (3.5%), added on top: the customer pays value + fee in UGX and receives the value in sats | `core/trade/constants.ts`, `buy-pricing.ts` |
| BR-2 | Sell fee | 450 bps (4.5%), deducted: the customer receives the UGX value minus the fee | `core/trade/constants.ts`, `sell-pricing.ts` |
| BR-3 | Buy quote validity | 90 seconds | `server/quotes/quote-service.ts` |
| BR-4 | Sell quote and invoice validity | 15 minutes | same |
| BR-5 | Late-payment grace for status checks | 10 minutes after expiry | `server/payments/payment-workflow.ts` |
| BR-6 | Status poll interval | 5 seconds | same |
| BR-7 | Unconfirmed payout gives up after | 120 polls (about 10 minutes), then review | same |
| BR-8 | Lightning payout cap | `MAX_PAYOUT_SATS` (default 100,000) | `.env` |
| BR-9 | Lightning routing fee cap | max(10 sats, 50 bps) | `.env` |
| BR-10 | Stuck order threshold (ops) | 15 minutes without change | `server/admin/admin-queries.ts` |
| BR-11 | Mobile number format | Ugandan `07` + 8 digits (with `0`, `256` or `+256`) | `core/trade/validation.ts` |
| BR-12 | Device order history | 50 most recent | `features/orders/order-history.ts` |
| BR-13 | Rounding | All conversions and fees use integer (bigint) arithmetic and round down to whole sats / UGX, so a customer never receives more than they paid for | `core/trade/pricing/math.ts` |

## 5. External interfaces

### 5.1 User interfaces
Customer site and ops console as described in [Frontend architecture](architecture/frontend.md). Mobile-first, dark theme by default, English only.

### 5.2 Software interfaces

| System | Purpose | Interface |
|---|---|---|
| MTN MoMo Open API | Collection (`requesttopay`) and Disbursement (`transfer`) | REST, OAuth2 client credentials per product, callbacks to `/api/callbacks/mtn` |
| Airtel Africa Open API | Collection (USSD push) and Disbursement | REST, OAuth2, encrypted PIN, callbacks to `/api/callbacks/airtel` |
| Blink | Lightning invoices and payments | GraphQL; Svix-signed callbacks to `/api/callbacks/blink` |
| LND | Lightning invoices and payments (alternative) | REST with macaroon and TLS certificate |
| Customer Lightning wallets | Resolve Lightning address to invoice | LNURL-pay over HTTPS |
| CoinGecko | BTC/USD price | REST `simple/price`, no key |
| open.er-api.com | USD/UGX exchange rate | REST, no key, updated daily |

### 5.3 Public API
Documented in [Backend architecture: API routes](architecture/backend.md#api-routes). Request and response schemas are the zod contracts in `features/*/…contract.ts`.

## 6. Non-functional requirements

| ID | Category | Requirement | Status |
|---|---|---|---|
| NFR-SEC-1 | Security | Customer phone numbers shall be encrypted at rest (AES-256-GCM) and only shown masked (`07•• ••• 456`) outside the ops console. | ✅ |
| NFR-SEC-2 | Security | Staff passwords shall be stored as scrypt hashes; TOTP secrets encrypted at rest. | ✅ |
| NFR-SEC-3 | Security | Session cookies shall be HTTP-only, SameSite=Strict, Secure in production, scoped to `/admin`. | ✅ |
| NFR-SEC-4 | Security | Secrets shall live only in environment variables, never in the repository. | ❌ A Blink API key is committed in `.env.example` history; must be rotated and removed. |
| NFR-SEC-5 | Security | Real mainnet funds shall require an explicit `LIGHTNING_LIVE=true`. | ✅ |
| NFR-REL-1 | Reliability | No customer shall be charged twice or paid twice for one order, including under retries, concurrent requests and duplicate callbacks. | ✅ See [guards](payment-flows.md#guards-against-paying-twice). |
| NFR-REL-2 | Reliability | Pending background work shall survive a restart of the web or worker process. | ✅ With Redis (AOF) and BullMQ. |
| NFR-REL-3 | Reliability | Every order status change shall be recorded in an append-only audit trail with actor and reason. | ✅ |
| NFR-PERF-1 | Performance | API responses for quotes and orders shall not wait on mobile money providers. | ✅ Provider calls run in the worker. |
| NFR-PERF-2 | Performance | Target response times and throughput. | ❓ |
| NFR-AVL-1 | Availability | Uptime target and support hours. | ❓ |
| NFR-SCL-1 | Scalability | The worker shall scale horizontally by running more copies; the web tier shall scale behind a load balancer with Redis pub/sub for live updates. | ✅ by design, not load-tested |
| NFR-A11Y-1 | Accessibility | Customer pages shall be usable with a keyboard and screen reader (labelled regions, live regions, error announcements, 44 px tap targets, reduced motion). Target: WCAG 2.2 AA. | 🟡 Built in; not audited. |
| NFR-UX-1 | Usability | A failed request shall tell the user, in plain language, what went wrong and what to do: the rule that blocked it (e.g. "The minimum trade is 5,000 UGX."), "We couldn't reach our payment partner just now. Please try again in a few minutes." when a payment provider is down, and a connection message when the device is offline. Internal details stay in the server log. | ✅ |
| NFR-PRIV-1 | Privacy | No customer account or tracking is required; order history stays on the device and can be cleared. | ✅ |
| NFR-MNT-1 | Maintainability | Business rules shall be isolated from I/O and covered by unit tests; providers and storage shall be swappable behind interfaces. | ✅ |
| NFR-MNT-2 | Maintainability | Documentation shall be updated in the same change as the code (see `CLAUDE.md`). | ✅ |
| NFR-CMP-1 | Compliance | Applicable Ugandan rules for virtual asset services and mobile money (KYC/AML, transaction limits, record keeping, licensing). | ❓ |

## Appendix A: Traceability

| Area | Requirements | Code |
|---|---|---|
| Rates | RATE-* | `server/rates/`, `features/rates/`, `app/api/rates` |
| Quotes | QUO-*, BR-1–4 | `core/trade/pricing`, `server/quotes/`, `app/api/quotes` |
| Orders | ORD-*, TRK-* | `server/orders/`, `core/orders/`, `app/api/orders`, `features/trade`, `features/orders` |
| Buy / sell | BUY-*, SELL-* | `server/payments/payment-workflow.ts`, `server/providers/` |
| History | HIS-* | `features/orders/order-history.ts`, `features/transactions/` |
| Support | SUP-* | `server/support/`, `features/support/` |
| Education, settings | EDU-*, SET-* | `features/quiz`, `core/quiz`, `features/guide`, `features/settings` |
| Ops console | OPS-* | `server/admin/`, `app/admin/`, `features/admin/` |
| Callbacks | CB-* | `server/callbacks/`, `app/api/callbacks/` |

## Appendix B: Open questions

Decisions needed from product, compliance and operations. Each answer should update the matching requirement above.

1. **Order limits (QUO-6):** minimum and maximum amount per order, per day and per phone number?
2. **KYC/AML and licensing (NFR-CMP-1):** which regulations apply, what identity checks are required at which amounts, and how long records must be kept?
3. **Rate source (RATE-2):** CoinGecko × open.er-api.com is built and fails closed. Still open: is a free public feed acceptable in production (rate limits, no SLA), should the desk use its own trading venue or a second source, and what happens if the price moves sharply during a quote?
4. **Fees:** are 3.5% buy and 4.5% sell final? Should network or provider fees be passed on separately?
5. **Refunds (OPS-11):** who approves refunds, how are they executed (mobile money, Lightning) and within what time?
6. **Completion notifications (TRK-8):** in-page message only, or SMS/push?
7. **Support workflow (SUP-2):** where do staff read and resolve messages, and what is the response-time target?
8. **Legal copy (SET-2):** final privacy policy, terms, fee and refund policy, risk notice.
9. **Service levels (NFR-PERF-2, NFR-AVL-1):** uptime, response-time targets, support hours, incident process.
10. **Deployment:** a password-protected test deployment on Railway is defined (Dockerfile, `railway/`). Still open: production hosting and region (including any data-residency requirement), CI/CD, backups and monitoring.
11. **Languages:** is English enough for launch, or are Luganda/Swahili required?
12. **Customer accounts:** are accounts needed later (cross-device history, saved addresses), and what would that change?
