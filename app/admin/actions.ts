"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { Side } from "@/core/trade/types";
import { adminActions, adminAuth, adminEnabled, sessionTokens } from "@/server/admin";
import { authorizeAction } from "@/server/admin/current-admin";
import { ADMIN_SESSION_COOKIE } from "@/server/admin/session-token";
import { HttpError } from "@/server/lib/http";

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
    if (error instanceof HttpError) return { error: error.message };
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
