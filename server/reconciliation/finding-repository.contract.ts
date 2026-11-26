import { beforeEach, describe, expect, it } from "vitest";
import type { FindingRepository } from "./finding-repository";

/** Behaviour every FindingRepository must have. */
export function findingRepositoryContract(name: string, setup: () => Promise<FindingRepository>) {
  describe(`${name} reconciliation findings`, () => {
    let repo: FindingRepository;
    beforeEach(async () => {
      repo = await setup();
    });

    const t = (minute: number) => new Date(Date.UTC(2026, 10, 25, 10, minute));
    const finding = { orderRef: "MOTC-AAA222", side: "buy" as const, kind: "paid_not_progressed" as const, detail: "MTN collection SUCCESSFUL; order is EXPIRED" };

    it("keeps one open finding per order and kind, bumping last seen on repeats", async () => {
      expect(await repo.record(finding, t(0))).toBe(true);
      expect(await repo.record(finding, t(5))).toBe(false);
      expect(await repo.record({ ...finding, kind: "completed_payout_unconfirmed" }, t(5))).toBe(true);

      const open = await repo.list({ open: true });
      expect(open).toHaveLength(2);
      expect(open.find((f) => f.kind === "paid_not_progressed")).toMatchObject({ ...finding, foundAt: t(0).toISOString(), lastSeenAt: t(5).toISOString() });
      expect(await repo.countOpen("buy")).toBe(2);
      expect(await repo.countOpen("sell")).toBe(0);
    });

    it("resolves once, with who and why, and opens a new finding if the mismatch comes back", async () => {
      await repo.record(finding, t(0));
      const [{ id }] = await repo.list({ open: true });

      expect(await repo.resolve(id, "admin:ops@motc.ug", "Refunded by MTN", t(10))).toBe(true);
      expect(await repo.resolve(id, "admin:ops@motc.ug", "again", t(11))).toBe(false);
      expect(await repo.list({ open: false })).toEqual([
        expect.objectContaining({ id, resolvedBy: "admin:ops@motc.ug", resolution: "Refunded by MTN", resolvedAt: t(10).toISOString() }),
      ]);
      expect(await repo.countOpen("buy")).toBe(0);

      expect(await repo.record(finding, t(20))).toBe(true);
      expect(await repo.listForOrder(finding.orderRef)).toHaveLength(2);
    });
  });
}
