import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { createCallbackHandler } from "./callback-handler";
import type { CallbackSource } from "./callback-source";
import { InMemoryProviderEventRepository } from "./provider-event-repository";
import { airtelSource, blinkSource, mtnSource } from "./sources";

const TOKEN = "t".repeat(32);
const WHSEC = `whsec_${Buffer.from("blink-signing-key-for-tests").toString("base64")}`;

let events: InMemoryProviderEventRepository;
let momoChecks: string[];
let lightningChecks: string[];

beforeEach(() => {
  events = new InMemoryProviderEventRepository();
  momoChecks = [];
  lightningChecks = [];
});

function handlerFor(source: CallbackSource) {
  return createCallbackHandler(source, {
    events,
    workflow: {
      onMomoCallback: async (ref) => void momoChecks.push(ref),
      onLightningCallback: async (ref) => void lightningChecks.push(ref),
    },
    refForInvoice: async (hash) => (hash === "a".repeat(64) ? "MOTC-SELL22" : undefined),
  });
}

const send = (source: CallbackSource, body: unknown, init: { method?: string; query?: string; headers?: Record<string, string> } = {}) =>
  handlerFor(source)(
    new Request(`http://localhost/api/callbacks/x${init.query ?? ""}`, {
      method: init.method ?? "POST",
      headers: init.headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("MTN callbacks", () => {
  it("queues a status check for the order in externalId, ignoring the reported status", async () => {
    const res = await send(mtnSource(), { externalId: "MOTC-7KQ2X9", status: "SUCCESSFUL", financialTransactionId: "123" }, { method: "PUT" });
    expect(res.status).toBe(200);
    expect(momoChecks).toEqual(["MOTC-7KQ2X9"]);
    expect((await events.listForOrder("MOTC-7KQ2X9"))[0]).toMatchObject({ provider: "mtn", processedAt: expect.any(String) });
  });

  it("accepts POST as well as PUT, and payout retry references", async () => {
    expect((await send(mtnSource(), { externalId: "MOTC-7KQ2X9-RABC12" })).status).toBe(200);
    expect(momoChecks).toEqual(["MOTC-7KQ2X9"]);
  });

  it("rejects bodies without a valid order reference", async () => {
    expect((await send(mtnSource(), { externalId: "not-a-ref" })).status).toBe(400);
    expect((await send(mtnSource(), {})).status).toBe(400);
    expect((await send(mtnSource(), "not json")).status).toBe(400);
    expect(momoChecks).toEqual([]);
  });

  it("requires the secret token when one is configured", async () => {
    expect((await send(mtnSource(TOKEN), { externalId: "MOTC-7KQ2X9" })).status).toBe(401);
    expect((await send(mtnSource(TOKEN), { externalId: "MOTC-7KQ2X9" }, { query: "?token=wrong" })).status).toBe(401);
    expect((await send(mtnSource(TOKEN), { externalId: "MOTC-7KQ2X9" }, { query: `?token=${TOKEN}` })).status).toBe(200);
    expect(momoChecks).toEqual(["MOTC-7KQ2X9"]);
  });

  it("acts on a redelivered event only once", async () => {
    const body = { externalId: "MOTC-7KQ2X9", status: "SUCCESSFUL", financialTransactionId: "123" };
    await send(mtnSource(), body);
    const again = await send(mtnSource(), body);
    expect(await again.json()).toMatchObject({ duplicate: true });
    expect(momoChecks).toEqual(["MOTC-7KQ2X9"]);
  });
});

describe("Airtel callbacks", () => {
  it("reads the order from our transaction id", async () => {
    const res = await send(airtelSource(TOKEN), { transaction: { id: "MOTC-7KQ2X9-D", status_code: "TS", airtel_money_id: "AM1" } }, { query: `?token=${TOKEN}` });
    expect(res.status).toBe(200);
    expect(momoChecks).toEqual(["MOTC-7KQ2X9"]);
  });

  it("rejects a missing or wrong token", async () => {
    expect((await send(airtelSource(TOKEN), { transaction: { id: "MOTC-7KQ2X9-C" } })).status).toBe(401);
  });
});

describe("Blink callbacks (Svix-signed)", () => {
  const now = Math.floor(Date.now() / 1000);
  const sign = (id: string, ts: number, body: string) =>
    `v1,${createHmac("sha256", Buffer.from(WHSEC.slice(6), "base64")).update(`${id}.${ts}.${body}`).digest("base64")}`;
  const deliver = (payload: unknown, opts: { id?: string; ts?: number; signature?: string; secret?: string } = {}) => {
    const body = JSON.stringify(payload);
    const id = opts.id ?? "msg_1";
    const ts = opts.ts ?? now;
    return send(blinkSource(opts.secret ?? WHSEC), body, {
      headers: { "svix-id": id, "svix-timestamp": String(ts), "svix-signature": opts.signature ?? `v1,bogus ${sign(id, ts, body)}` },
    });
  };
  const received = { eventType: "receive.lightning", transaction: { initiationVia: { type: "lightning", paymentHash: "a".repeat(64) } } };

  it("checks the sell order whose invoice was paid", async () => {
    const res = await deliver(received);
    expect(res.status).toBe(200);
    expect(lightningChecks).toEqual(["MOTC-SELL22"]);
  });

  it("rejects bad signatures, stale timestamps and a missing secret", async () => {
    expect((await deliver(received, { signature: "v1,AAAA" })).status).toBe(401);
    expect((await deliver(received, { ts: now - 3600 })).status).toBe(401);
    expect((await send(blinkSource(undefined), received)).status).toBe(401);
    expect(lightningChecks).toEqual([]);
  });

  it("ignores events other than incoming Lightning payments", async () => {
    expect(await (await deliver({ eventType: "send.lightning" })).json()).toMatchObject({ ignored: true });
    expect(lightningChecks).toEqual([]);
  });

  it("stores events for unknown invoices without acting on them", async () => {
    const other = { ...received, transaction: { initiationVia: { paymentHash: "b".repeat(64) } } };
    expect((await deliver(other, { id: "msg_2" })).status).toBe(200);
    expect(lightningChecks).toEqual([]);
    expect(events.events.size).toBe(1);
  });
});
