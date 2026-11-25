import { makeOrder, makeQuote } from "@/server/orders/order-repository.contract";
import { paymentRecordsContract } from "./payment-records.contract";
import { InMemoryPaymentRecordRepository } from "./payment-records";

paymentRecordsContract("in-memory", async () => ({ repo: new InMemoryPaymentRecordRepository(), order: makeOrder(makeQuote()) }));
