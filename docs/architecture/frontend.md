# Frontend architecture

The frontend is a Next.js 16 App Router app with React 19. It has two parts: the **customer site** (mobile-first, no accounts) and the **ops console** at `/admin`. Customer pages fetch data in the browser with TanStack Query; the ops console renders on the server and changes data through server actions.

Related: [System overview](overview.md) · [Backend](backend.md) · [Payment flows](../payment-flows.md) · [SRS](../srs.md)

## Folder structure

| Folder | Holds |
|---|---|
| `app/` | Routes only: layouts and thin pages that compose feature components. `app/(site)` is the customer site, `app/admin` the ops console, `app/api` the backend. |
| `features/<name>/` | Everything for one feature: `components/`, `hooks/`, content, contracts, stores. |
| `components/layout/` | Site header, footer, main nav, mobile tab bar, logo, theme toggle. |
| `components/shared/` | Composites reused across features (`SegmentedControl`, `QaAccordion`, `HelpField`, `TextField`, `PageContainer`, `Callout`, `CopyButton`, `Masked`, `StatusDot`, …). |
| `components/ui/` | shadcn/ui primitives (accordion, alert-dialog, badge, button, card, input, label, separator, switch, tabs, textarea, toggle, toggle-group). |
| `hooks/` | Generic client hooks (countdown, clipboard, stepper, theme, persistent store, `useIsClient`). |
| `lib/` | Helpers: API client, number formatting, nav matching, theme, localStorage stores. |
| `config/site.ts` | Site name, tagline, main nav, mobile tabs, footer nav, social links. |
| `core/` | Pure domain code shared with the backend: pricing, validation, order stages, quiz logic. |

### Naming conventions inside `features/`

| Suffix | Meaning | Example |
|---|---|---|
| `*.content.ts` | Static UI copy and data, looked up by side, stage or network instead of branching in components | `trade.content.ts`, `order.content.ts` |
| `*.contract.ts` | zod request/response schemas shared by the browser and the API routes | `order.contract.ts`, `support.contract.ts` |
| `*.schema.ts` | zod schemas for forms or responses | `order-form.schema.ts`, `rates.schema.ts` |
| `*.store.ts` | localStorage-backed stores | `preferences.store.ts`, `quiz-progress.store.ts` |
| `*.machine.ts` | Reducer-based screen state machine | `quiz.machine.ts` |
| `*.model.ts` | Pure view-model functions with tests | `transactions.model.ts` |
| `*.api.ts` | fetch wrappers and query keys | `orders.api.ts` |

## Routes

### Customer site: `app/(site)/`

[`app/(site)/layout.tsx`](../../app/(site)/layout.tsx) wraps every page in the site header, footer and mobile tab bar.

| URL | Page | Main content |
|---|---|---|
| `/` | [`page.tsx`](../../app/(site)/page.tsx) | Hero with the **order box** (`#trade`), how-it-works walkthrough (`#how`), quiz teaser, FAQ (`#faq`) |
| `/order/[ref]` | [`order/[ref]/page.tsx`](../../app/(site)/order/[ref]/page.tsx) | Live order status: header, timeline, action panel, summary. Not indexed by search engines. |
| `/transactions` | [`transactions/page.tsx`](../../app/(site)/transactions/page.tsx) | "My orders": this device's saved orders with stats |
| `/guide` | [`guide/page.tsx`](../../app/(site)/guide/page.tsx) | Buy and sell guides, fees and good-to-know notes |
| `/learn` | [`learn/page.tsx`](../../app/(site)/learn/page.tsx) | "Bitcoin trail" quiz: 5 lessons × 3 questions |
| `/support` | [`support/page.tsx`](../../app/(site)/support/page.tsx) | Contact form (pre-fills `?ref=`), FAQ, safety note |
| `/settings` | [`settings/page.tsx`](../../app/(site)/settings/page.tsx) | Theme, privacy preferences, default network, clear history, legal (`#legal`), country |

**Navigation:** desktop shows a main nav (Home, Guide, Quiz, Support, Settings) from the `lg` breakpoint up. Phones get a fixed bottom tab bar (Home, OTC = `/#trade`, Orders, Support, Settings) with 44 px tap targets and safe-area padding. The header also shows the live rate pill and a theme toggle.

### Ops console: `app/admin/`

The admin layout has no site header, footer or tab bar, and every page is `noindex, nofollow`.

| URL | Page | Main content |
|---|---|---|
| `/admin/login` | [`login/page.tsx`](../../app/admin/login/page.tsx) | Email, password and authenticator code |
| `/admin` | [`(console)/page.tsx`](../../app/admin/(console)/page.tsx) | Order list with views **Needs review** (default), **Stuck** (unchanged 15+ min while in progress), **All**, plus search by ref |
| `/admin/orders/[ref]` | [`(console)/orders/[ref]/page.tsx`](../../app/admin/(console)/orders/[ref]/page.tsx) | Order facts, payment legs, audit trail, raw provider callbacks; resolve actions for `NEEDS_REVIEW` orders |
| `/admin/settings` | [`(console)/settings/page.tsx`](../../app/admin/(console)/settings/page.tsx) | Pause/resume buying and selling, Lightning float balance |

## Rendering model

- **Server components by default.** Pages and static sections render on the server; interactive pieces are client components (`"use client"`).
- **Cache Components is on** (`cacheComponents: true` in [`next.config.ts`](../../next.config.ts)). Anything that reads request data (params, search params, pathname, cookies) sits inside `<Suspense>` with a skeleton fallback. In Next.js 16 `params` is a Promise: client components unwrap it with `use(params)`.
- **No `middleware.ts`, `loading.tsx`, `error.tsx` or `not-found.tsx`.** Loading and error states are handled inside feature components (for example `OrderView` shows a skeleton, a 404 message and an error message).
- **Hydration guard:** pages that depend on localStorage (`/transactions`, `/learn`) render a skeleton until `useIsClient()` is true, so server defaults never flash.

## State and data

| Kind of state | Where it lives | How |
|---|---|---|
| Server data (customer site) | TanStack Query cache | One `QueryClient` per browser session ([`app/providers.tsx`](../../app/providers.tsx)), `retry: 2`, refetch on window focus |
| Server data (ops console) | Server components | Read directly through `adminQueries`; no client cache |
| Form state | react-hook-form | zod resolvers, validate on touch |
| Preferences, theme, order history, quiz progress | localStorage | `createPersistentStore` + `useSyncExternalStore` |
| Screen state | React state / reducers | e.g. the quiz state machine |

### API client

[`lib/api-client.ts`](../../lib/api-client.ts) `apiRequest(url, schema, init)` sends JSON, throws `ApiError(status, message)` for any non-2xx response (using the API's `{ error }` body, or a plain fallback from `fallbackMessage(status)` when the response isn't the API's JSON, e.g. the host's own 502 page), throws `ApiError(0, OFFLINE_MESSAGE)` when the request never reaches the server (a deliberate abort passes through unchanged), and validates successful responses with the zod schema from the shared contract. Fetch wrappers and query keys are in [`features/orders/orders.api.ts`](../../features/orders/orders.api.ts).

| Query key | Hook | Refresh |
|---|---|---|
| `["rates"]` | `useRates` | every 15 s |
| `["order", ref]` | `useOrder` | SSE stream, polling fallback |
| `["orders", refs]` | `useTransactions` | every 5 s while any order is in progress |

### Placing an order

```mermaid
sequenceDiagram
    participant B as Order box
    participant Q as useQuotePreview
    participant S as useStartOrder
    participant API as /api
    participant H as order history (localStorage)
    B->>Q: side, amount, unit (useWatch)
    Q-->>B: live preview with core previewQuote() + current rate
    B->>S: submit (validated by orderFormSchema)
    S->>S: idempotencyKey ??= crypto.randomUUID()
    S->>API: POST /api/quotes
    S->>API: POST /api/orders (Idempotency-Key header)
    API-->>S: { ref }
    S->>H: add { ref, side, createdAt }
    S->>B: router.push(/order/ref)
```

1. [`useOrderForm`](../../features/trade/hooks/use-order-form.ts) sets defaults (buy, UGX, 200,000, MTN) and applies the saved default network after hydration.
2. [`useQuotePreview`](../../features/trade/hooks/use-quote-preview.ts) shows "You receive" live, using **the same pricing code as the server** (`core/trade/pricing`). The official price is still the quote the server creates.
3. [`useStartOrder`](../../features/trade/hooks/use-start-order.ts) keeps one idempotency key per attempt in a `useRef`, so a retry of the same attempt can't create a second order. It creates a quote, then the order, saves the ref on the device and navigates to the order page. The button reads "Locking your rate…" while pending; errors show in an alert box.
4. Validation ([`order-form.schema.ts`](../../features/trade/order-form.schema.ts)): positive whole amount, Ugandan mobile number, and a Lightning address required only for buys (`name@wallet.com`, or `name@localhost:port` for regtest testing, which the server refuses unless `LNURL_ALLOW_HTTP=true`). The server re-validates with the shared contract.

### Live order updates

[`features/orders/hooks/use-order.ts`](../../features/orders/hooks/use-order.ts):

- Loads the order with `useQuery(["order", ref])`; no retry on 404.
- While the order is not final, opens `new EventSource("/api/orders/<ref>/stream")`. Each message is validated with the `publicOrder` schema and written into the query cache, so the page re-renders.
- If the stream errors, polls every 3 s until it reconnects (`EventSource` reconnects on its own).
- Closes the stream when the order reaches a final status (`COMPLETED`, `EXPIRED`, `FAILED`, `REFUNDED`) or the user leaves the page.

**Known gap:** because `EXPIRED` is final, a late payment that later moves the order to `NEEDS_REVIEW` only shows after a reload.

### The order page

The order's **stage** (see [Payment flows](../payment-flows.md#order-statuses)) drives the headline, the timeline (pending → confirming → completed) and the action panel, through a lookup table in [`order-action-panel.tsx`](../../features/orders/components/panels/order-action-panel.tsx):

| Stage | Buy | Sell |
|---|---|---|
| pending | **Approve on your phone:** countdown to quote expiry, PIN safety note | **Pay invoice:** QR code (`lightning:` URI), countdown, copy button, wallet deep link |
| confirming | Processing | Processing |
| completed | Completed, with the payment preimage as proof | Completed |
| expired / attention / refunded | Outcome panel; "attention" links to `/support?ref=<ref>` | same |

### Client-side storage

All in localStorage through [`lib/persistent-store.ts`](../../lib/persistent-store.ts): observable, cached snapshots, synced across tabs, and tolerant of private mode or a full quota.

| Key | Contents | Source |
|---|---|---|
| `motc-theme` | `dark` \| `light` \| `system` | [`lib/theme/theme.ts`](../../lib/theme/theme.ts) |
| `motc-preferences` | `hideAmounts`, `saveHistory`, `orderAlerts`, `defaultNetwork` | [`preferences.store.ts`](../../features/preferences/preferences.store.ts) |
| `motc-orders` | up to 50 `{ ref, side, createdAt }`, newest first; not saved when `saveHistory` is off | [`order-history.ts`](../../features/orders/order-history.ts) |
| `motc-quiz` | best stars and XP per lesson | [`quiz-progress.store.ts`](../../features/quiz/quiz-progress.store.ts) |

There are no customer accounts in v1: "My orders" is whatever this device saved.

**Known gap:** the `orderAlerts` preference ("Show a message when an order completes") is saved but nothing reads it yet.

## Features

| Feature | Purpose | Key files |
|---|---|---|
| `trade` | The order box: side tabs, amount with UGX/sats unit, live quote, network picker, phone, Lightning address | `components/order-box.tsx`, `hooks/use-*.ts` |
| `orders` | Order page, API client, contracts, device order history, SSE hook | `components/order-view.tsx`, `orders.api.ts`, `order.contract.ts` |
| `transactions` | "My orders" list, stats (completed orders only), hide-amounts toggle | `transactions.model.ts` (tested) |
| `rates` | Live rate pill and badge | `use-rates.ts` |
| `home`, `how-it-works`, `guide` | Content-driven marketing and education pages | `*.content.ts` |
| `quiz` | "Bitcoin trail": lessons, streaks, XP, 50/50 lifeline, levels | `quiz.machine.ts`, logic in `core/quiz` |
| `support` | Contact form (name 2–80, optional order ref, message 10–2000) | `support.contract.ts`, `hooks/use-support-form.ts` |
| `settings`, `preferences` | Theme, privacy switches, default network, clear history, legal copy | `components/preferences-section.tsx` |
| `admin` | Ops console header, status chips, login form, order actions, trading toggle | `components/*` |

### Quiz

Two layers of state:
- [`quiz.machine.ts`](../../features/quiz/quiz.machine.ts) handles the screens: map, playing a lesson, result.
- [`core/quiz/session.ts`](../../core/quiz/session.ts) is a pure reducer for the session itself: pick an answer, use the 50/50 lifeline, go to the next question.

Scoring ([`core/quiz/scoring.ts`](../../core/quiz/scoring.ts)):
- 100 XP per correct answer, plus 25 per streak step.
- Levels by lessons done: Curious Pleb, Sat Stacker, Hodler, Satoshi Scholar.

Progress keeps the best result per lesson and unlocks lessons in order.

## Ops console

| Concern | Implementation |
|---|---|
| **Sign-in** | [`login-form.tsx`](../../features/admin/components/login-form.tsx) → server action `signIn` in [`app/admin/actions.ts`](../../app/admin/actions.ts). Email, password and 6-digit TOTP code. Generic error message; "locked for 15 minutes" after 5 failures. Disabled without `ADMIN_SECRET`. |
| **Session** | Signed cookie `motc_admin`: `httpOnly`, `secure` in production, `sameSite=strict`, `path=/admin`, valid 8 h. Sign-out deletes it. |
| **Protection** | No middleware. Every console page calls `requireAdmin()` (redirects to login); every server action calls `authorizeAction("operator")`, which re-reads the user from the database each time. |
| **Roles** | `operator` can act; `viewer` sees everything but the action forms are hidden ("Viewers can't take actions"). |
| **Actions** | `useActionState` forms posting to server actions, which return `{ error }` or `{ done }`, then `refresh()` the page. Reason required (5+ characters). |
| **Order actions** | Only for `NEEDS_REVIEW`: Retry payout (Lightning for buys, mobile money for sells), Mark refunded, Mark failed. |
| **Trading** | Pause/resume each side with a reason; shows who paused it and when. Lightning float shown in sats. |
| **Time zone** | Timestamps in East Africa Time (`Africa/Kampala`). |

## UI system

| Concern | Implementation |
|---|---|
| Components | [shadcn/ui](https://ui.shadcn.com) (`radix-nova` style) on the unified `radix-ui` package, variants with `class-variance-authority`, class merging with `cn`. Config: [`components.json`](../../components.json). |
| Styling | Tailwind CSS 4 with no config file; tokens in [`app/globals.css`](../../app/globals.css) via `@theme inline`. |
| Colours | Dark theme by default (background `#0b0d12`), light theme on `[data-theme="light"]` (background `#f6f7f9`). Brand: Bitcoin orange `#f7931a` (`#b45309` for text in light mode). Network colours: MTN `#ffcb05`, Airtel `#e40000`. Semantic tokens for buy/sell, success, warning, danger. |
| Dark mode | Keyed on the `data-theme` attribute (`@custom-variant dark`). An inline script in `<head>` applies the saved theme before first paint, so there is no flash. "System" follows `prefers-color-scheme` live. The header toggle switches light/dark; Settings also offers system. |
| Fonts | Self-hosted with `next/font/local`: Inter (body), Space Grotesk (headings), JetBrains Mono (numbers and refs). |
| Icons | lucide-react |
| Decoration | Plain section backgrounds (`bg-subtle`, `bg-how`); the hero keeps a soft orange glow (`bg-glow`). No patterned backgrounds. |

## Accessibility

- Labelled navigation regions ("Main", "App", "Footer", "Ops", "Order views") and `aria-current` on the active page and step.
- `aria-live="polite"` on the rate pill, the live quote, order panels, the how-it-works detail and form success states.
- Field errors use `role="alert"`, are linked with `aria-describedby` and set `aria-invalid`. The countdown uses `role="timer"`.
- `fieldset`/`legend` for the network picker; 44 px minimum tap targets; decorative icons `aria-hidden`.
- Motion is limited to `motion-safe:`.
- Amounts hidden with `Masked` are announced as "Amount hidden".

## Privacy

- The browser only ever receives the masked phone number (`phoneMasked`).
- Order history stays on the device, can be turned off, and can be cleared (with a confirmation dialog).
- "Hide amounts" masks totals and amounts on `/transactions` (not on the order page).
- Order pages are `noindex`; admin pages are `noindex, nofollow`.
- Safety copy about never sharing a PIN or seed phrase appears on payment panels, the support page and in the quiz.

## Formatting and language

- English only; all copy lives in `*.content.ts` files (no i18n library yet).
- Whole numbers with `Intl.NumberFormat("en-US")`; currency shown as a suffix ("UGX", "sats") by [`lib/format.ts`](../../lib/format.ts).
- Fee percentages appear as fixed text in the guide, how-it-works and settings copy, while the order box reads them from `core/trade/pricing`. Changing a fee means updating both.

## Testing

The frontend's own test today is [`features/transactions/transactions.model.test.ts`](../../features/transactions/transactions.model.test.ts). Shared logic used by the UI (pricing, validation, quiz session and scoring) is tested in `core/`. There are no component or end-to-end tests yet.
