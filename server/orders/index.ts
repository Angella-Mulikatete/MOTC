import { Queue } from "bullmq";
import { getRepositories } from "@/server/db/repositories";
import { env } from "@/server/env";
import { BullMqScheduler } from "@/server/jobs/bullmq-scheduler";
import { InProcessScheduler } from "@/server/jobs/in-process-scheduler";
import type { JobScheduler } from "@/server/jobs/job-scheduler";
import { createOrderJobHandler } from "@/server/jobs/order-job-handler";
import { ORDER_QUEUE, type OrderJob } from "@/server/jobs/order-jobs";
import { createRedis } from "@/server/lib/redis";
import { singleton } from "@/server/lib/singleton";
import { PaymentWorkflow } from "@/server/payments/payment-workflow";
import { getLightningAddressResolver, getLightningProvider, getMobileMoneyProvider, payoutLimits } from "@/server/providers";
import { LimitService } from "@/server/limits/limit-service";
import { QuoteService } from "@/server/quotes/quote-service";
import { rateProvider } from "@/server/rates";
import { InMemoryOrderEventBus, type OrderEventBus } from "./order-events";
import { OrderService } from "./order-service";
import { RedisOrderEventBus } from "./redis-order-event-bus";

// Composition root: the only place that picks concrete implementations.
// With REDIS_URL: durable BullMQ jobs (run by `bun run worker`) + Redis pub/sub.
// Without it: in-process timers + in-memory events (single instance, dev/tests).

const redisUrl = env().REDIS_URL;

export const orderEvents: OrderEventBus = singleton("order-events", () =>
  redisUrl ? new RedisOrderEventBus(createRedis(redisUrl), createRedis(redisUrl)) : new InMemoryOrderEventBus(),
);

export const orderQueue = redisUrl
  ? singleton("order-queue", () => new Queue<OrderJob>(ORDER_QUEUE, { connection: createRedis(redisUrl) }))
  : undefined;

export const jobScheduler: JobScheduler = singleton("job-scheduler", () =>
  orderQueue ? new BullMqScheduler(orderQueue) : new InProcessScheduler((job) => handleOrderJob(job)),
);

export const limitService = singleton("limit-service", () => {
  const { limits, orders } = getRepositories();
  return new LimitService({ limits, orders });
});

export const quoteService = singleton("quote-service", () => new QuoteService(getRepositories().quotes, rateProvider, limitService));

export const orderService = singleton(
  "order-service",
  () =>
    new OrderService({
      orders: getRepositories().orders,
      quotes: quoteService,
      events: orderEvents,
      scheduler: jobScheduler,
      lightning: getLightningProvider(),
      limits: limitService,
    }),
);

export const paymentWorkflow = singleton(
  "payment-workflow",
  () =>
    new PaymentWorkflow({
      orders: orderService,
      records: getRepositories().payments,
      lightning: getLightningProvider(),
      resolver: getLightningAddressResolver(),
      momo: getMobileMoneyProvider,
      scheduler: jobScheduler,
      limits: payoutLimits(),
      tradingLimits: limitService,
    }),
);

/** Runs one job (used by the worker and the in-process scheduler). */
export const handleOrderJob = createOrderJobHandler(orderService, jobScheduler, paymentWorkflow);
