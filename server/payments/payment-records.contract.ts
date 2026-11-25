import { beforeEach, describe, expect, it } from "vitest";
import type { Order } from "@/core/orders";
import type { PaymentRecordRepository } from "./payment-records";

/** Behaviour every PaymentRecordRepository must have. `setup` returns the repo and a saved order. */
export function paymentRecordsContract(name: string, setup: () => Promise<{ repo: PaymentRecordRepository; order: Order }>) {
  describe(`${name} payment records`, () => {
    let repo: PaymentRecordRepository;
    let order: Order;
    beforeEach(async () => {
      ({ repo, order } = await setup());
    });

    it("upserts mobile money records by provider ref and finds them by order and direction", async () => {
      const base = { orderRef: order.ref, network: "mtn" as const, amountUgx: 207_000 };
      await repo.saveMomo({ ...base, direction: "collect", providerRef: "ref-c", status: "PENDING" });
      await repo.saveMomo({ ...base, direction: "collect", providerRef: "ref-c", status: "SUCCESSFUL", providerTxId: "MTN1" });
      await repo.saveMomo({ ...base, direction: "payout", providerRef: "ref-d", status: "PENDING" });

      expect(await repo.findMomoFor(order.ref, "collect")).toEqual({ ...base, direction: "collect", providerRef: "ref-c", status: "SUCCESSFUL", providerTxId: "MTN1" });
      expect((await repo.findMomoFor(order.ref, "payout"))?.providerRef).toBe("ref-d");
      expect(await repo.findMomoFor("MOTC-NONE22", "collect")).toBeUndefined();
    });

    it("upserts one Lightning payout per order, keeping the original invoice", async () => {
      const record = { orderRef: order.ref, bolt11: "lnbcrt1payout", paymentHash: "ph1", amountSats: 60_606, status: "PENDING" as const, attempts: 0 };
      await repo.saveLnPayment(record);
      await repo.saveLnPayment({ ...record, status: "SUCCEEDED", attempts: 2, preimage: "pre", feeSats: 3 });

      expect(await repo.findLnPayment(order.ref)).toEqual({ ...record, status: "SUCCEEDED", attempts: 2, preimage: "pre", feeSats: 3 });
      expect(await repo.findLnPayment("MOTC-NONE22")).toBeUndefined();
    });

    it("marks an invoice settled without failing for unknown hashes", async () => {
      await expect(repo.markInvoiceSettled("unknown", new Date())).resolves.toBeUndefined();
    });
  });
}
