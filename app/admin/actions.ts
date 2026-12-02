"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { TRADE_LIMIT_FIELDS, type LimitOverride } from "@/core/limits";
import type { Side } from "@/core/trade/types";
import { parseDigits } from "@/lib/format";
import { adminActions, adminAuth, adminEnabled, sessionTokens } from "@/server/admin";
import { authorizeAction } from "@/server/admin/current-admin";
import { ADMIN_SESSION_COOKIE } from "@/server/admin/session-token";
import { HttpError, isHttpError } from "@/server/lib/http";

export interface ActionState {
  error?: string;
  done?: string;
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Turns expected failures into a message for the form; anything else is a real error. */
async function attempt(run: () => Promise<string>): Promise<ActionState> {
  try {
    return { done: await run() };
  } catch (error) {
    if (isHttpError(error)) return { error: error.message };
    if (error instanceof Error && error.name === "IllegalTransitionError") return { error: "That action no longer applies to this order. Reload to see its current status." };
    throw error;
  }
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  if (!adminEnabled()) return { error: "The ops console is not configured (ADMIN_SECRET)." };
  const result = await adminAuth().login(field(form, "email"), String(form.get("password") ?? ""), field(form, "code"));
  if (!result.ok) {
    return { error: result.reason === "locked" ? "Too many attempts. This account is locked for 15 minutes." : "Email, password or code is incorrect." };
  }
  const { value, expires } = sessionTokens().issue(result.user.id);
  (await cookies()).set(ADMIN_SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    expires,
  });
  redirect("/admin");
}

export async function signOut() {
  (await cookies()).delete({ name: ADMIN_SESSION_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

const ORDER_ACTIONS = {
  retry: { run: "retryPayout", done: "Payout queued again." },
  refund: { run: "markRefunded", done: "Order marked refunded." },
  fail: { run: "markFailed", done: "Order marked failed." },
} as const;

export async function orderAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    const action = ORDER_ACTIONS[field(form, "action") as keyof typeof ORDER_ACTIONS];
    if (!action) throw new HttpError(400, "Unknown action");
    await adminActions()[action.run](admin, field(form, "ref"), field(form, "reason"));
    refresh();
    return action.done;
  });
}

export async function tradingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    const side = field(form, "side") as Side;
    if (side !== "buy" && side !== "sell") throw new HttpError(400, "Unknown side");
    const paused = field(form, "paused") === "true";
    await adminActions().setTradingPaused(admin, side, paused, field(form, "reason"));
    refresh();
    return `${side === "buy" ? "Buying" : "Selling"} ${paused ? "paused" : "resumed"}.`;
  });
}

export async function resolveFindingAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    await adminActions().resolveFinding(admin, field(form, "id"), field(form, "reason"));
    refresh();
    return "Finding resolved.";
  });
}

const sideOf = (form: FormData): Side => {
  const side = field(form, "side");
  if (side !== "buy" && side !== "sell") throw new HttpError(400, "Unknown side");
  return side;
};

/** A typed amount ("2,000,000"), or undefined when the field was left empty. */
const amountField = (form: FormData, name: string) => (field(form, name) === "" ? undefined : parseDigits(field(form, name)));

export async function globalLimitsAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    const side = sideOf(form);
    const value = (name: string) => {
      const n = amountField(form, name);
      if (n === undefined) throw new HttpError(422, "Fill in every limit");
      return n;
    };
    const limits = {
      minUgx: value("minUgx"),
      maxUgx: value("maxUgx"),
      dailyMaxUgx: value("dailyMaxUgx"),
      monthlyMaxUgx: value("monthlyMaxUgx"),
      hourlyPayoutMaxUgx: value("hourlyPayoutMaxUgx"),
    };
    await adminActions().setGlobalLimits(admin, side, limits, field(form, "reason"));
    refresh();
    return `${side === "buy" ? "Buy" : "Sell"} limits saved.`;
  });
}

export async function limitOverrideAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    const override: LimitOverride = Object.fromEntries(TRADE_LIMIT_FIELDS.map((f) => [f, amountField(form, f)]).filter(([, v]) => v !== undefined));
    await adminActions().setLimitOverride(admin, field(form, "phone"), sideOf(form), override, field(form, "reason"));
    refresh();
    return "Override saved.";
  });
}

export async function removeOverrideAction(_: ActionState, form: FormData): Promise<ActionState> {
  return attempt(async () => {
    const admin = await authorizeAction("operator");
    await adminActions().removeLimitOverride(admin, field(form, "id"), field(form, "reason"));
    refresh();
    return "Override removed.";
  });
}
