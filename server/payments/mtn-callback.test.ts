import { describe, expect, it } from "vitest";
import { createMtnCallbackHandler } from "./mtn-callback";

function setup() {
  const nudged: string[] = [];
  const handler = createMtnCallbackHandler({ onMomoCallback: async (ref) => void nudged.push(ref) });
  const send = (body: unknown, method = "PUT") =>
    handler(new Request("http://localhost/api/callbacks/mtn", { method, body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { nudged, send };
}

describe("MTN callback handler", () => {
  it("queues a status check for the order named in externalId, ignoring the reported status", async () => {
    const { nudged, send } = setup();
    const res = await send({ externalId: "MOTC-7KQ2X9", status: "SUCCESSFUL", amount: "5", financialTransactionId: "123" });
    expect(res.status).toBe(200);
    expect(nudged).toEqual(["MOTC-7KQ2X9"]);
  });

  it("accepts POST as well as PUT", async () => {
    const { nudged, send } = setup();
    expect((await send({ externalId: "MOTC-7KQ2X9" }, "POST")).status).toBe(200);
    expect(nudged).toEqual(["MOTC-7KQ2X9"]);
  });

  it("rejects bodies without a valid order reference", async () => {
    const { nudged, send } = setup();
    expect((await send({ externalId: "not-a-ref" })).status).toBe(400);
    expect((await send({})).status).toBe(400);
    expect((await send("not json")).status).toBe(400);
    expect(nudged).toEqual([]);
  });
});
