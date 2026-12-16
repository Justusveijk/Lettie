import { createHmac } from "node:crypto";
import { config } from "./config";
import type { Store } from "./store/types";
import { todayIn } from "./time";
import type { User } from "./types";

/**
 * Abuse limits. Every AI answer costs money, so each one passes three gates: a short burst
 * limit and a daily limit per person, and one daily ceiling for the whole service. Free checks
 * are counted on a hidden, hashed ledger per calendar month that survives WIS ALLES, so
 * deleting and starting again does not hand out new free checks that month. Keys hold HMAC hashes only, never a raw phone
 * number, email or IP address, and expire with their window.
 */

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** The free ledger counts per calendar month (free tier: N questions a month), kept a little past the month's end. */
export const FREE_LEDGER_SECONDS = 32 * DAY;

export function hashKey(value: string): string {
  return createHmac("sha256", config.linkSecret).update(`limit:${value}`).digest("base64url").slice(0, 32);
}

/** The free-check ledger key: by phone (WhatsApp), else email (web), else the account itself. */
export function freeKeyFor(user: Pick<User, "id" | "phone"> & { email?: string | null }, now = new Date()): string {
  return `free:${todayIn(now).slice(0, 7)}:${personKey(user)}`;
}

/** The family's shared free-check ledger for this month (decided 16 Dec: N free questions per family, not per person). */
export function familyFreeKey(familyId: string, now = new Date()): string {
  return `free:${todayIn(now).slice(0, 7)}:f:${familyId}`;
}

/**
 * The ledgers one free question is counted on: the person's own, and the family's when they are
 * in one. Both must have room. The person's own ledger means leaving a family (or joining a new
 * one) doesn't hand out new free questions; the family ledger means 6 people share the same N.
 */
export function freeKeysFor(user: Pick<User, "id" | "phone" | "familyId"> & { email?: string | null }, now = new Date()): string[] {
  const keys = [freeKeyFor(user, now)];
  if (user.familyId) keys.push(familyFreeKey(user.familyId, now));
  return keys;
}

/** Free questions used this month: the strictest of the person's and the family's ledger. */
export async function freeUsedThisMonth(store: Store, user: Pick<User, "id" | "phone" | "familyId"> & { email?: string | null }, now = new Date()): Promise<number> {
  const used = await Promise.all(freeKeysFor(user, now).map((k) => store.peekLimit(k)));
  return Math.min(Math.max(0, ...used), config.freeChecks);
}

/** Who someone is for the hidden ledgers: hashed phone (WhatsApp), else hashed email (web), else the account. */
export function personKey(user: Pick<User, "id" | "phone"> & { email?: string | null }): string {
  if (user.phone) return `p:${hashKey(user.phone)}`;
  if (user.email) return `e:${hashKey(user.email.toLowerCase())}`;
  return `u:${user.id}`;
}

/** Free checks already used this month by whoever has this phone or email, also after WIS ALLES. */
export async function freeUsedBefore(store: Store, who: { phone?: string; email?: string | null }, now = new Date()): Promise<number> {
  const key = freeKeyFor({ id: "", phone: who.phone ?? "", email: who.email ?? null }, now);
  return Math.min(await store.peekLimit(key), config.freeChecks);
}

export type FreeGate = { allowed: true; keys: string[]; count: number } | { allowed: false };

/**
 * Claims one free check of this month before the AI runs (atomic per ledger, so ten photos at once
 * can't all slip through). Counted on the person's ledger and, in a family, on the family's shared
 * ledger; if either is full, whatever was claimed is handed back. The monthly ledgers are the
 * source of truth; `user.freeUsed` only mirrors them. Refund with `refundFreeCheck(store, keys)`.
 */
export async function claimFreeCheck(store: Store, user: User, now = new Date()): Promise<FreeGate> {
  const claimed: string[] = [];
  let count = 0;
  for (const key of freeKeysFor(user, now)) {
    const r = await store.hitLimit(key, FREE_LEDGER_SECONDS, config.freeChecks);
    if (!r.allowed) {
      await refundFreeCheck(store, claimed);
      return { allowed: false };
    }
    claimed.push(key);
    count = Math.max(count, r.count);
  }
  return { allowed: true, keys: claimed, count };
}

export async function refundFreeCheck(store: Store, keys: string[] | null | undefined): Promise<void> {
  for (const key of keys ?? []) await store.refundLimit(key);
}

export type BudgetResult = "ok" | "user_burst" | "user_day" | "service_day";

/** The spend gates for one AI answer (`who` is a user id). */
export async function claimAiBudget(store: Store, who: string, log?: (e: string, d?: Record<string, unknown>) => void): Promise<BudgetResult> {
  if (!(await store.hitLimit(`ai:10m:${who}`, 10 * MINUTE, config.checksPerUserPer10Min)).allowed) {
    log?.("security_rate_limited", { gate: "user_burst" });
    return "user_burst";
  }
  if (!(await store.hitLimit(`ai:day:${who}`, DAY, config.checksPerUserPerDay)).allowed) {
    log?.("security_rate_limited", { gate: "user_day" });
    return "user_day";
  }
  const total = await store.hitLimit(`ai:service:${new Date().toISOString().slice(0, 10)}`, DAY, config.checksPerDayTotal);
  if (!total.allowed) {
    // Alert: set up a log alert on this event (see docs/SECURITY.md).
    log?.("alert_service_daily_cap", { cap: config.checksPerDayTotal });
    return "service_day";
  }
  return "ok";
}

/** Generic helper for the smaller limits. */
export async function withinLimit(store: Store, key: string, windowSeconds: number, limit: number): Promise<boolean> {
  return (await store.hitLimit(key, windowSeconds, limit)).allowed;
}

export const LIMITS = {
  /** Sign-in codes requested from one network address per hour. */
  codesPerIpPerHour: { window: HOUR, limit: 10 },
  /** Sign-in codes sent to one email address per day (on top of 5 an hour). */
  codesPerEmailPerDay: { window: DAY, limit: 10 },
  /** Family invites one person can make per day. */
  invitesPerUserPerDay: { window: DAY, limit: 10 },
  /** Family sign-in links one person can make per day. */
  memberLinksPerUserPerDay: { window: DAY, limit: 5 },
  /** Wrong START codes one WhatsApp user can try per day. */
  startCodesPerUserPerDay: { window: DAY, limit: 5 },
  /** Checkouts started from one network address per hour. */
  checkoutsPerIpPerHour: { window: HOUR, limit: 10 },
  /** Voice transcriptions per person per day. */
  transcriptionsPerUserPerDay: { window: DAY, limit: 60 },
  /** Simulator messages per network address per hour (only when the simulator is on). */
  simulatorPerIpPerHour: { window: HOUR, limit: 60 },
} as const;

/** The caller's IP on Vercel (x-real-ip is set by Vercel's edge, not by the client), hashed. */
export function ipKey(headers: Headers): string {
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return hashKey(`ip:${ip}`);
}
