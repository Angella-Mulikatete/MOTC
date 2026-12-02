# Code walkthrough: quotes and orders

What each file in the quote and order path does, in the order a request travels: helper, repositories, services, API routes, then the database tables. Line numbers match the files in the repository at the time of writing; long blocks are shortened with `…`.

Related: [Backend architecture](architecture/backend.md) · [Database](database.md)

## Key ideas used everywhere

| Idea | Meaning in this codebase |
|---|---|
| **Interface + implementations** | A file declares an interface (a list of operations). Two classes implement it: one in memory for tests and quick dev, one on Postgres. Services only see the interface. |
| **Repository** | The object that stores and loads one kind of thing (quotes, orders) and hides how. [`server/db/repositories/index.ts`](../server/db/repositories/index.ts) picks Postgres when `DATABASE_URL` is set, memory otherwise. |
| **Service** | Holds the business rules (expired? already used? legal status move?). Receives its repositories through the constructor. |
| **Dependency injection** | A class is *given* what it depends on instead of creating it. Services import their dependencies as `import type` only; the composition root ([`server/orders/index.ts`](../server/orders/index.ts)) decides which real objects to plug in, and tests plug in their own. Even the clock is injectable (`now = new Date()` parameters). |
| **Atomic check-and-change** | Never "read, decide, write". One SQL statement checks the condition and changes the row, so two requests at once can't both win. |
| **Singleton registry** | One shared instance per name per process (not the classic private-constructor Singleton). The classes stay normal, so tests can create fresh ones. |

---

## 1. Singleton registry

[`server/lib/singleton.ts`](../server/lib/singleton.ts): makes sure there is exactly one instance of each service or store per server process, shared by every route.

```ts
1  const registry = globalThis as typeof globalThis & { __motc?: Map<string, unknown> };

7  export function singleton<T>(key: string, create: () => T): T {
8    registry.__motc ??= new Map();
9    if (!registry.__motc.has(key)) registry.__motc.set(key, create());
10   return registry.__motc.get(key) as T;
11 }
```

- **1:** `globalThis` is the one global object of the process. The cast tells TypeScript it may carry an extra property `__motc`: a `Map` from name to instance.
- **8:** `??=` assigns only if the value is `undefined`, so the Map is created once.
- **9:** first call for this key: run `create()` and store the result. Being a function, `create` builds the object only when first needed.
- **10:** every later call returns the same stored object.

**Why it exists:** `next dev` reloads modules when you save. A plain `const repo = new InMemoryQuoteRepository()` would be rebuilt and lose its data, and two route files could hold different copies (`/api/quotes` saves a quote that `/api/orders` can't see). With Postgres it still matters: the event bus keeps live listeners in memory, and each repository set or bus opens database and Redis connections.

**Limit:** one copy **per process**. The web server and the worker each have their own; they share data through Postgres and live updates through Redis.

---

## 2. Quote repository

[`server/quotes/quote-repository.ts`](../server/quotes/quote-repository.ts): the interface for storing quotes, plus the in-memory implementation.

```ts
3  export interface QuoteRepository {
4    save(quote: Quote): Promise<void>;
5    find(id: string): Promise<Quote | undefined>;
6    /** Atomically marks a quote used; false if it was already used. */
7    claim(id: string): Promise<boolean>;
8  }

10 export class InMemoryQuoteRepository implements QuoteRepository {
11   private quotes = new Map<string, Quote>();   // id → quote
12   private used = new Set<string>();            // ids already claimed
…
22   async claim(id: string) {
23     if (this.used.has(id)) return false;
24     this.used.add(id);
25     return true;
26   }
27 }
```

- `claim` marks the quote used and returns `false` if someone already did: one quote can create only one order.
- `implements QuoteRepository` makes TypeScript check that every method exists with the right shape.
- Methods are `async` even though a Map is instant, so they match the interface the Postgres version must also fit.

### Postgres version

[`server/db/repositories/drizzle-quote-repository.ts`](../server/db/repositories/drizzle-quote-repository.ts)

```ts
11 async save(quote: Quote) {
12   await this.db.insert(quotes).values(quoteToRow(quote));
13 }
15 async find(id: string) {
16   const [row] = await this.db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
17   return row && quoteFromRow(row);
18 }
21 async claim(id: string) {
22   const claimed = await this.db
23     .update(quotes)
24     .set({ usedAt: new Date() })
25     .where(and(eq(quotes.id, id), isNull(quotes.usedAt)))
26     .returning({ id: quotes.id });
27   return claimed.length === 1;
28 }
```

- `quoteToRow` / `quoteFromRow` convert between the `Quote` object and table columns.
- `claim` is one statement: `UPDATE quotes SET used_at = now() WHERE id = ? AND used_at IS NULL RETURNING id`. When two requests race, Postgres lets one update succeed; the other updates 0 rows and gets `false`.

---

## 3. Quote service

[`server/quotes/quote-service.ts`](../server/quotes/quote-service.ts): how long quotes live, how they are priced, when they can be used.

```ts
6  import type { RateProvider } from "@/server/rates/rate-provider";
7  import type { QuoteRepository } from "./quote-repository";

10 export const QUOTE_TTL_SECONDS: Record<Side, number> = { buy: 90, sell: 15 * 60 };

12 export class QuoteService {
13   constructor(
14     private readonly quotes: QuoteRepository,
15     private readonly rates: RateProvider,
16   ) {}
```

- **6–7:** dependencies are imported as types only. The file never names `MockRateProvider` or `DrizzleQuoteRepository`.
- **10:** buy quotes live 90 s (time to approve the mobile money prompt); sell quotes 15 min (the Lightning invoice's life).
- **13–16:** `private readonly` in the constructor is TypeScript shorthand for "store this argument on the object".

```ts
18 async create({ side, amount, unit }: CreateQuoteRequest, now = new Date()): Promise<Quote> {
19   const rateUgxPerBtc = await this.rates.getUgxPerBtc();
20   const preview = previewQuote({ side, amount, unit, rateUgxPerBtc });
21   if (!preview) throw new HttpError(422, "Enter an amount to get a quote");
23   const quote: Quote = {
24     ...preview,
25     id: crypto.randomUUID(),
26     createdAt: now.toISOString(),
27     expiresAt: new Date(now.getTime() + QUOTE_TTL_SECONDS[side] * 1000).toISOString(),
28   };
29   await this.quotes.save(quote);
30   return quote;
31 }

34 async claim(id: string, now = new Date()): Promise<Quote> {
35   const quote = await this.quotes.find(id);
36   if (!quote) throw new HttpError(404, "Quote not found");
37   if (new Date(quote.expiresAt) <= now) throw new HttpError(410, "This quote has expired. Please re-quote.");
38   if (!(await this.quotes.claim(id))) throw new HttpError(409, "This quote was already used");
39   return quote;
40 }
```

- **18:** `now = new Date()` is an injectable clock: tests pass a fixed time to check expiry without waiting.
- **20:** `previewQuote` (in `core/`) is pure maths: amount + rate + fee → sats, fee, you pay, you receive.
- **21:** an invalid amount throws `HttpError(422)`, which the route turns into a 422 response.
- **34–40:** checked in order: missing → 404, expired → 410, already used → 409.

Wired in [`server/orders/index.ts:37`](../server/orders/index.ts): `new QuoteService(getRepositories().quotes, rateProvider)`. Tests use `new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider())`.

---

## 4. Order repository

[`server/orders/order-repository.ts`](../server/orders/order-repository.ts): the interface for storing orders, two custom errors, and the in-memory implementation.

```ts
37 export class ConcurrencyError extends Error { … }        // someone changed the order first
45 export class IdempotencyConflictError extends Error { … } // an order already exists for this key

53 export interface OrderRepository {
54   insert(order: Order, idempotencyKey?: string): Promise<void>;
61   update(next: Order, change: StatusChange): Promise<Order>;
62   findByRef(ref: string): Promise<Order | undefined>;
63   findRefByIdempotencyKey(key: string): Promise<string | undefined>;
65   findRefByInvoiceHash(paymentHash: string): Promise<string | undefined>;
67   list(query: OrderQuery): Promise<OrderSummary[]>;
68 }
```

**Optimistic locking:** `update` succeeds only if `next.version` equals the stored version. You read the order at version 3 and save with the condition "only if still version 3"; on success it becomes 4. If another job saved first, your save throws `ConcurrencyError` and you re-read. No database lock is held while you work.

Lines 5–34 (`OrderSummary`, `OrderQuery`, `toSummary`) serve the ops console order list.

### Postgres version

[`server/db/repositories/drizzle-order-repository.ts`](../server/db/repositories/drizzle-order-repository.ts)

- **`insert` (32–69):** one transaction writes the `orders` row, the `ln_invoices` row (sell only) and the first `order_events` rows. The phone number is stored encrypted plus a hash. A unique-constraint error on `idempotency_key` becomes `IdempotencyConflictError`.
- **`update` (72–88):** `UPDATE orders … WHERE ref = ? AND version = ?`. No row back means the versions didn't match → `ConcurrencyError`. The same transaction inserts one `order_events` row.

---

## 5. Order service

[`server/orders/order-service.ts`](../server/orders/order-service.ts): owns order creation and every status change.

```ts
20 interface Deps {
21   orders: OrderRepository;      // storage
22   quotes: QuoteService;         // to claim the quote
23   events: OrderEventBus;        // live updates
24   scheduler: JobScheduler;      // to set the expiry job
25   lightning: LightningProvider; // to create sell invoices
26 }
29 export type OrderPatch = Pick<Partial<Order>, "preimage">;
```

Five dependencies are grouped into one object. `OrderPatch` is the only extra field a status change may set (the Lightning preimage).

### `create` (36–79)

```ts
37 const existing = idempotencyKey && (await this.findByIdempotencyKey(idempotencyKey));
38 if (existing) return { order: existing, created: false };
41 const quote = await quotes.claim(input.quoteId);
42 if (quote.side === "buy" && !input.lightningAddress) throw new HttpError(422, "A Lightning address is required");
45 const order: Order = {
46   ref: generateOrderRef(),                     // MOTC-7KQ2X9 (no 0/O/1/I)
47   side: quote.side,                            // from the quote, not the request
48   status: "AWAITING_PAYMENT",
49   quote,                                       // copied in: the price never changes
51   msisdn: toInternationalMsisdn(input.phone),  // "0772 123 456" → "256772123456"
55   history: [{ from: "QUOTED", to: "AWAITING_PAYMENT", at: now }],
56   version: 0,
   …
59 if (order.side === "sell") order.invoice = await lightning.createInvoice({ … externalId: order.ref });
67 // Buy: the mobile money prompt is sent by the collect-momo job, not inside this request.
69 try { await orders.insert(order, idempotencyKey); }
71 catch (error) { /* lost a same-key race: return the winner's order */ }
77 await this.deps.scheduler.schedule({ name: "expire-order", ref: order.ref }, Date.parse(quote.expiresAt) - Date.now());
```

- **37–38, idempotency:** a weak connection or double tap resends the same `Idempotency-Key`, and gets the existing order instead of a second one (`created: false`, HTTP 200, no second payment flow).
- **59:** sells get their Lightning invoice now, because the user needs it on screen. It expires with the quote.
- **67:** buys send the mobile money prompt from a background job, so the request stays fast and failures can be retried.
- **69–76:** two requests with the same key that both pass line 37 race on the unique column; the loser returns the winner's order.

### Reading (82–90)

- `peek(ref)`: the order exactly as stored (payment jobs need the true state, e.g. to detect late payments).
- `get(ref)`: expires the order first if its time has run out, so users never see a stale "awaiting payment".

### `advance` (93–106): every status change

```ts
94  for (let attempt = 1; ; attempt++) {
95    const current = await this.deps.orders.findByRef(ref);
97    const next = { ...transition(current, to, new Date(), reason, actor), ...patch };
98    try {
99      const saved = await this.deps.orders.update(next, next.history[next.history.length - 1]);
100     await this.deps.events.publish(toPublicOrder(saved));
101     return saved;
102   } catch (error) {
103     if (!(error instanceof ConcurrencyError) || attempt >= MAX_WRITE_ATTEMPTS) throw error;
104   }
105 }
```

1. Read the latest version.
2. `transition()` (in `core/`) checks the move is legal, adds a history entry, and returns a new object.
3. Save with the version check.
4. Publish the masked public order to the event bus.
5. On `ConcurrencyError`, loop and retry (up to 3 attempts). Any other error is re-thrown.

Two jobs advancing the same order at once, traced:

```
read   FUNDED v1                                     ← job A
read   FUNDED v1                                     ← job B reads the same copy
save   FUNDED→PAYING_OUT with v1 ✓ now v2            ← A saves first
save   FUNDED→NEEDS_REVIEW with v1 ✗ ConcurrencyError
read   PAYING_OUT v2                                 ← B re-reads
save   PAYING_OUT→NEEDS_REVIEW with v2 ✓ now v3      ← both changes kept, history correct
```

### `expireIfOverdue` (117–126)

Still unpaid and past expiry → `EXPIRED`. If a payment job moved the order to `FUNDED` a moment earlier, the move is no longer legal; the method returns the current state instead of failing.

---

## 6. Live event bus

[`server/orders/order-events.ts`](../server/orders/order-events.ts): pushes status changes to whichever screens are watching right now. Nothing is stored here; the permanent history is the `order_events` **table**.

```ts
9  export interface OrderEventBus {
10   publish(order: PublicOrder): Promise<void>;
11   subscribe(ref: string, listener: OrderListener): () => void;  // returns an unsubscribe function
13   ready(): Promise<void>;                                       // resolves once the subscription is live
14 }

17 export class LocalListeners {
18   private listeners = new Map<string, Set<OrderListener>>();     // order ref → listeners
20   add(ref, listener) { … return () => { set.delete(listener); if (set.size === 0) this.listeners.delete(ref); }; }
30   emit(order) { this.listeners.get(order.ref)?.forEach((listener) => listener(order)); }
33 }
```

- `InMemoryOrderEventBus` (36–48) uses `LocalListeners` directly: one process only.
- [`RedisOrderEventBus`](../server/orders/redis-order-event-bus.ts) (production) publishes to the Redis channel `motc:order-updates`. Every web instance subscribes once, validates each message with zod and emits it to its own listeners. Only the masked public order travels.

---

## 7. Quotes API route

[`app/api/quotes/route.ts`](../app/api/quotes/route.ts)

```ts
8  export const POST = handle(async (request: Request) => {
9    const input = await parseBody(request, createQuoteRequest);
11   if ((await getRepositories().settings.getTrading())[input.side].paused) {
12     throw new HttpError(503, `${PAUSED_MESSAGE[input.side]}. Please try again later.`);
13   }
14   const quote = await quoteService.create(input);
15   return Response.json({ id: quote.id, expiresAt: quote.expiresAt }, { status: 201 });
16 });
```

- **8:** `handle()` turns an `HttpError` into a JSON error with that status, a payment provider failure into a 503 the user can act on, and anything else into a 500.
- **9:** `parseBody` validates the JSON with a zod schema. Bad input → 400.
- **11–13:** circuit breaker: if an operator paused this side, 503.

---

## 8. Orders API route

[`app/api/orders/route.ts`](../app/api/orders/route.ts)

```ts
11 export const GET = handle(async (request: Request) => {
12   const refs = (new URL(request.url).searchParams.get("refs") ?? "").split(",").filter(Boolean);
13   if (refs.length > MAX_REFS || !refs.every(isOrderRef)) throw new HttpError(400, "Invalid order references");
14   const orders = await Promise.all(refs.map((ref) => orderService.get(ref)));
15   return Response.json({ orders: orders.filter((o) => o !== undefined).map(toPublicOrder) });
16 });

18 export const POST = handle(async (request: Request) => {
19   const input = await parseBody(request, createOrderRequest);
20   const idempotencyKey = request.headers.get("Idempotency-Key") ?? undefined;
21   const { order, created } = await orderService.create(input, idempotencyKey);
23   if (created) {
25     await (isSimulationEnabled() ? scheduleSimulation(jobScheduler, order) : paymentWorkflow.start(order));
26   }
27   return Response.json({ ref: order.ref }, { status: created ? 201 : 200 });
28 });
```

- **GET:** batch lookup for the device's saved orders; at most 50 well-formed refs; unknown refs omitted; phone numbers masked.
- **POST:** only a **new** order starts the money flow. With only mock providers in dev, a scripted simulation runs instead.

---

## 9. Live order stream

[`app/api/orders/[ref]/stream/route.ts`](../app/api/orders/[ref]/stream/route.ts): Server-Sent Events. The browser opens one long-lived response, and the server writes a message into it whenever the order changes.

```ts
12 const { ref } = await ctx.params;                       // params is a Promise in Next.js 16
13 if (!(await orderService.get(ref))) throw new HttpError(404, "Order not found");
16 const stream = new ReadableStream<Uint8Array>({
17   async start(controller) {
18     let closed = false;
19     const write = (chunk: string) => { if (!closed) controller.enqueue(encoder.encode(chunk)); };
22     const close = () => { if (closed) return; closed = true; cleanup(); controller.close(); };
28     const send = (order: PublicOrder) => {
29       write(`data: ${JSON.stringify(order)}\n\n`);
30       if (isTerminal(order.status)) close();
31     };
33     const unsubscribe = orderEvents.subscribe(ref, send);
34     const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);
35     cleanup = () => { unsubscribe(); clearInterval(heartbeat); };
39     request.signal.addEventListener("abort", close);
41     // Subscribe first, then read: no update can slip in between.
42     await orderEvents.ready();
43     const current = await orderService.get(ref);
44     if (current) send(toPublicOrder(current));
45   },
46   cancel: () => cleanup(),
47 });
```

- **SSE format:** `data: {json}` followed by a blank line is one message; a line starting with `:` is a comment the browser ignores.
- **`write`** only writes while open; **`close`** is safe to call twice; **`send`** closes the stream at a final status (`COMPLETED`, `EXPIRED`, `FAILED`, `REFUNDED`).
- **34:** a ping every 15 s stops proxies and mobile networks from cutting an idle-looking connection.
- **35, 39:** cleanup (leave the listener list, stop the timer) runs when the order finishes or the user closes the tab, so nothing leaks.
- **41–44:** subscribing first and reading second means a change landing between the two is never missed. `ready()` waits for the Redis subscription to be live.
- **Response headers (49–55):** `text/event-stream`, `no-cache, no-transform` (so proxies don't buffer), `keep-alive`.

The browser side is [`features/orders/hooks/use-order.ts`](../features/orders/hooks/use-order.ts): an `EventSource` that writes each message into the React Query cache, falling back to polling every 3 s while the stream is down. See [Frontend architecture](architecture/frontend.md#live-order-updates).

One update's full journey:

```
worker: confirm-collection job
  └─ orderService.advance(FUNDED)
       ├─ save to Postgres (version check + order_events row)
       └─ orderEvents.publish(public order) ─► Redis "motc:order-updates"
                                                 └─ web: RedisOrderEventBus → LocalListeners.emit(ref)
                                                        └─ send(order) → "data: {...}" → browser EventSource
```

---

## 10. Database tables

See [Database](database.md) for every table. The three in this path:

- **`quotes`:** the frozen price; `used_at` is the column the atomic claim flips.
- **`orders`:** `ref` (public), `quote_id` (unique: one order per quote), encrypted phone plus HMAC, unique `idempotency_key`, `version` for optimistic locking.
- **`order_events`:** append-only audit trail, one row per status change, written in the same transaction.

## The whole path

```
POST /api/quotes ─► QuoteService.create ─► rates + previewQuote ─► QuoteRepository.save ─► quotes row

POST /api/orders ─► OrderService.create
                      ├─ QuoteService.claim ─► UPDATE quotes SET used_at … WHERE used_at IS NULL
                      ├─ (sell) lightning.createInvoice
                      ├─ OrderRepository.insert ─► orders + ln_invoices + order_events (1 transaction)
                      └─ scheduler: expire-order
                   paymentWorkflow.start ─► background jobs
                                                │
                        each job calls OrderService.advance
                          ├─ transition()             checks the move is legal
                          ├─ OrderRepository.update   version check + order_events row
                          └─ events.publish(public order) ─► Redis or in-memory bus
                                                                 │
GET /api/orders/[ref]/stream ◄── subscribe(ref) ◄────────────────┘
   └─ "data: {order}" to the browser until the status is final
```
