import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "@/core/limits";
import type { LimitRepository } from "./limit-repository";

/** Behaviour every LimitRepository must have. */
export function limitRepositoryContract(name: string, setup: () => Promise<LimitRepository>) {
  describe(`${name} limits`, () => {
    let repo: LimitRepository;
    beforeEach(async () => {
      repo = await setup();
    });

    const audit = { reason: "Launch limits", updatedBy: "admin:ops@motc.ug" };

    it("stores global limits per side", async () => {
      expect(await repo.getGlobal("buy")).toBeUndefined();
      await repo.setGlobal("buy", DEFAULT_LIMITS.buy, audit);
      await repo.setGlobal("buy", { ...DEFAULT_LIMITS.buy, maxUgx: 3_000_000 }, audit);
      expect(await repo.getGlobal("buy")).toMatchObject({ ...DEFAULT_LIMITS.buy, maxUgx: 3_000_000, ...audit });
      expect(await repo.getGlobal("sell")).toBeUndefined();
    });

    it("upserts, finds, lists and removes per-number overrides, keeping unset fields unset", async () => {
      await repo.setOverride("256772123456", "07•• ••• 456", "buy", { maxUgx: 5_000_000 }, audit);
      await repo.setOverride("256772123456", "07•• ••• 456", "buy", { maxUgx: 5_000_000, dailyMaxUgx: 10_000_000 }, audit);
      await repo.setOverride("256772123456", "07•• ••• 456", "sell", { maxUgx: 0 }, audit);

      expect(await repo.getOverride("256772123456", "buy")).toEqual({ maxUgx: 5_000_000, dailyMaxUgx: 10_000_000 });
      expect(await repo.getOverride("256772123456", "sell")).toEqual({ maxUgx: 0 });
      expect(await repo.getOverride("256700000000", "buy")).toBeUndefined();

      const listed = await repo.listOverrides();
      expect(listed).toHaveLength(2);
      expect(listed[0]).toMatchObject({ msisdnMasked: "07•• ••• 456", ...audit });
      expect(JSON.stringify(listed)).not.toContain("256772123456");

      const sell = listed.find((o) => o.side === "sell")!;
      expect(await repo.removeOverride(sell.id)).toBe(true);
      expect(await repo.removeOverride(sell.id)).toBe(false);
      expect(await repo.getOverride("256772123456", "sell")).toBeUndefined();
    });
  });
}
