import { singleton } from "@/server/lib/singleton";
import { getLightningProvider, getMobileMoneyProvider } from "@/server/providers";
import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { QuoteService } from "@/server/quotes/quote-service";
import { rateProvider } from "@/server/rates";
import { OrderEvents } from "./order-events";
import { InMemoryOrderRepository } from "./order-repository";
import { OrderService } from "./order-service";

// Composition root: wires interfaces to implementations once per process.

export const orderEvents = singleton("order-events", () => new OrderEvents());

export const quoteService = singleton(
  "quote-service",
  () => new QuoteService(new InMemoryQuoteRepository(), rateProvider),
);

export const orderService = singleton(
  "order-service",
  () =>
    new OrderService({
      orders: new InMemoryOrderRepository(),
      quotes: quoteService,
      events: orderEvents,
      lightning: getLightningProvider(),
      momo: getMobileMoneyProvider,
    }),
);
