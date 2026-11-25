import { InMemoryQuoteRepository } from "@/server/quotes/quote-repository";
import { repositoryContract } from "./order-repository.contract";
import { InMemoryOrderRepository } from "./order-repository";

repositoryContract("in-memory", async () => ({
  orders: new InMemoryOrderRepository(),
  quotes: new InMemoryQuoteRepository(),
}));
