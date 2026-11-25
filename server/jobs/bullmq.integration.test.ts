import { Queue, Worker } from "bullmq";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PublicOrder } from "@/features/orders/order.contract";
import { createRedis } from "@/server/lib/redis";
import { InMemoryOrderRepository } from "@/server/orders/order-repository";
import { makeOrder, makeQuote } from "@/server/orders/order-repository.contract";
import { OrderService } from "@/server/orders/order-service";
import { RedisOrderEventBus } from "@/server/orders/redis-order-event-bus";
import { MockLightningProvider } from "@/server/providers/lightning/mock-lightning-provider";
import { MockMobileMoneyProvider } from "@/server/providers/momo/mock-mobile-money-provider";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { MockRateProvider } from "@/server/rates/mock-rate-provider";
import { BullMqScheduler } from "./bullmq-scheduler";
import { createOrderJobHandler } from "./order-job-handler";
import type { OrderJob } from "./order-jobs";

const url = process.env.TEST_REDIS_URL;

const waitFor = async (check: () => boolean | Promise<boolean>, timeoutMs = 8_000) => {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise((r) => setTimeout(r, 50));
  }
};

// Runs only when a test Redis is configured (TEST_REDIS_URL in .env.test.local).
describe.skipIf(!url)("BullMQ worker + Redis pub/sub", () => {
  const queueName = `orders-test-${crypto.randomUUID().slice(0, 8)}`;
  const connections: ReturnType<typeof createRedis>[] = [];
  const redis = () => {
    const c = createRedis(url!);
    connections.push(c);
    return c;
  };

  let queue: Queue<OrderJob>;
  let orders: InMemoryOrderRepository;
  let service: OrderService;
  let handled: OrderJob[];
  const startWorker = () =>
    new Worker<OrderJob>(
      queueName,
      async (job) => {
        handled.push(job.data);
        await createOrderJobHandler(service, new BullMqScheduler(queue))(job.data);
      },
      { connection: redis(), concurrency: 5 },
    );

  beforeAll(async () => {
    queue = new Queue<OrderJob>(queueName, { connection: redis() });
    orders = new InMemoryOrderRepository();
    handled = [];
    service = new OrderService({
      orders,
      quotes: new QuoteService(new InMemoryQuoteRepository(), new MockRateProvider()),
      events: new RedisOrderEventBus(redis(), redis()), // the "worker" side publishes
      scheduler: new BullMqScheduler(queue),
      lightning: new MockLightningProvider(),
      momo: (network) => new MockMobileMoneyProvider(network),
    });
  });

  afterAll(async () => {
    await queue.obliterate({ force: true });
    await queue.close();
    await Promise.all(connections.map((c) => c.quit()));
  });

  const newOrder = async () => {
    const order = makeOrder(makeQuote());
    await orders.insert(order);
    return order;
  };

  it("runs a job in the worker and fans the update out to another process over pub/sub", async () => {
    const webInstance = new RedisOrderEventBus(redis(), redis()); // a separate "web" process
    const received: PublicOrder[] = [];
    const order = await newOrder();
    webInstance.subscribe(order.ref, (o) => received.push(o));
    await webInstance.ready();

    const worker = startWorker();
    await new BullMqScheduler(queue).schedule({ name: "advance-order", ref: order.ref, to: "FUNDED", reason: "test" }, 100);

    await waitFor(() => received.length > 0);
    expect(received[0]).toMatchObject({ ref: order.ref, status: "FUNDED", stage: "confirming" });
    expect(JSON.stringify(received[0])).not.toContain(order.msisdn); // only the masked view travels
    expect((await orders.findByRef(order.ref))?.status).toBe("FUNDED");
    await worker.close();
  });

  it("queues the same step for the same order only once", async () => {
    const order = await newOrder();
    const scheduler = new BullMqScheduler(queue);
    const job: OrderJob = { name: "advance-order", ref: order.ref, to: "FUNDED", reason: "dup" };
    await Promise.all([scheduler.schedule(job, 50), scheduler.schedule(job, 50), scheduler.schedule(job, 50)]);

    const worker = startWorker();
    await waitFor(async () => (await orders.findByRef(order.ref))?.status === "FUNDED");
    await new Promise((r) => setTimeout(r, 300));
    expect(handled.filter((j) => j.ref === order.ref)).toHaveLength(1);
    await worker.close();
  });

  it("runs a step chain in order even when every step is overdue when the worker starts", async () => {
    // Regression: steps scheduled independently ran concurrently after downtime and got stuck at FUNDED.
    const order = await newOrder();
    await new BullMqScheduler(queue).schedule(
      {
        name: "advance-order",
        ref: order.ref,
        to: "FUNDED",
        reason: "chain",
        then: [
          { afterMs: 20, to: "PAYING_OUT", reason: "chain" },
          { afterMs: 20, to: "COMPLETED", reason: "chain" },
        ],
      },
      20,
    );
    await new Promise((r) => setTimeout(r, 500)); // no worker running: everything is overdue

    const worker = startWorker();
    await waitFor(async () => (await orders.findByRef(order.ref))?.status === "COMPLETED");
    expect((await orders.findByRef(order.ref))?.history.map((h) => h.to)).toEqual([
      "AWAITING_PAYMENT",
      "FUNDED",
      "PAYING_OUT",
      "COMPLETED",
    ]);
    await worker.close();
  });

  it("keeps delayed jobs across a worker restart", async () => {
    const order = await newOrder();
    const first = startWorker();
    await new BullMqScheduler(queue).schedule({ name: "advance-order", ref: order.ref, to: "FUNDED", reason: "restart" }, 600);
    await first.close(); // "crash" before the job is due

    expect((await orders.findByRef(order.ref))?.status).toBe("AWAITING_PAYMENT");
    const second = startWorker();
    await waitFor(async () => (await orders.findByRef(order.ref))?.status === "FUNDED");
    await second.close();
  });
});
