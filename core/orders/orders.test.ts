import { describe, expect, it } from "vitest";
import {
  generateOrderRef,
  IllegalTransitionError,
  isOrderRef,
  orderRefFrom,
  isTerminal,
  ORDER_STATUSES,
  toStage,
  transition,
  type Order,
} from "./index";

const NOW = new Date("2026-11-24T10:00:00Z");

const order = (status: Order["status"]): Order =>
  ({ ref: "MOTC-ABC234", status, history: [], updatedAt: "", createdAt: "" }) as unknown as Order;

describe("transition", () => {
  it("moves along the happy path and records history", () => {
    let o = order("AWAITING_PAYMENT");
    for (const to of ["FUNDED", "PAYING_OUT", "COMPLETED"] as const) o = transition(o, to, NOW);
    expect(o.status).toBe("COMPLETED");
    expect(o.history.map((h) => h.to)).toEqual(["FUNDED", "PAYING_OUT", "COMPLETED"]);
    expect(o.updatedAt).toBe(NOW.toISOString());
  });

  it("does not mutate the input order", () => {
    const o = order("AWAITING_PAYMENT");
    transition(o, "FUNDED", NOW);
    expect(o.status).toBe("AWAITING_PAYMENT");
  });

  it.each([
    ["AWAITING_PAYMENT", "COMPLETED"],
    ["COMPLETED", "FUNDED"],
    ["EXPIRED", "FUNDED"],
    ["FUNDED", "EXPIRED"],
  ] as const)("rejects %s → %s", (from, to) => {
    expect(() => transition(order(from), to, NOW)).toThrow(IllegalTransitionError);
  });

  it("lets an expired order go to review when a late payment lands", () => {
    expect(transition(order("EXPIRED"), "NEEDS_REVIEW", NOW).status).toBe("NEEDS_REVIEW");
  });

  it("treats only outcome statuses as terminal", () => {
    expect(ORDER_STATUSES.filter(isTerminal)).toEqual(["COMPLETED", "EXPIRED", "FAILED", "REFUNDED"]);
  });
});

describe("toStage", () => {
  it("maps internal statuses onto user-facing stages", () => {
    expect(toStage("AWAITING_PAYMENT")).toBe("pending");
    expect(toStage("PAYING_OUT")).toBe("confirming");
    expect(toStage("NEEDS_REVIEW")).toBe("attention");
  });
});

describe("order refs", () => {
  it("generates valid, varied references", () => {
    const refs = new Set(Array.from({ length: 50 }, generateOrderRef));
    expect(refs.size).toBe(50);
    refs.forEach((ref) => expect(isOrderRef(ref)).toBe(true));
  });

  it.each(["MOTC-ABC12O", "motc-abc234", "MOTC-ABCD"])("rejects %s", (ref) => {
    expect(isOrderRef(ref)).toBe(false);
  });
});

describe("orderRefFrom", () => {
  it.each([
    ["MOTC-7KQ2X9", "MOTC-7KQ2X9"],
    ["MOTC-7KQ2X9-C", "MOTC-7KQ2X9"],
    ["motc-7kq2x9-R1a2b-D", "MOTC-7KQ2X9"],
    ["not-a-ref", undefined],
    ["MOTC-7KQ", undefined],
  ])("%s → %s", (input, expected) => {
    expect(orderRefFrom(input)).toBe(expected);
  });
});
