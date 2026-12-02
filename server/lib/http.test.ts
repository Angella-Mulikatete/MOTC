import { describe, expect, it, vi } from "vitest";
import { handle, HttpError, isHttpError } from "./http";

describe("handle", () => {
  it("turns an HttpError into a JSON response with its status", async () => {
    const res = await handle(async () => {
      throw new HttpError(422, "The minimum trade is 5,000 UGX.");
    })();
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "The minimum trade is 5,000 UGX." });
  });

  it("recognises an HttpError from another bundled copy of the class", async () => {
    // What a second copy of the class produces: a different constructor, same global brand.
    const foreign = Object.assign(new Error("Too many requests"), { status: 429, headers: { "Retry-After": "5" }, [Symbol.for("motc.http-error")]: true });
    expect(foreign instanceof HttpError).toBe(false);

    const res = await handle(async () => {
      throw foreign;
    })();
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("5");
  });

  it("hides anything else behind a 500", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handle(async () => {
      throw new Error("database exploded");
    })();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Something went wrong. Please try again." });
    log.mockRestore();
  });
});

describe("isHttpError", () => {
  it("rejects look-alikes without the brand", () => {
    expect(isHttpError(Object.assign(new Error("x"), { status: 400 }))).toBe(false);
    expect(isHttpError(null)).toBe(false);
    expect(isHttpError("nope")).toBe(false);
  });
});
