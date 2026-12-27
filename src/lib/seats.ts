import { appStoreOf } from "./app-stores";
import { config } from "./config";
import type { PaymentProvider } from "./payments";
import { isPaying } from "./plan";
import type { Store } from "./store/types";
import type { Family, User } from "./types";

/**
 * How many people fit in a family: four in the plan (LETTIE_FAMILY_SEATS), plus each extra person
 * they pay for, up to eight (LETTIE_MAX_SEATS). Decided by Justus on 26 December 2026.
 */
export function maxExtraSeats(): number {
  return Math.max(0, config.maxSeats - config.familySeats);
}

/** A number of extra people from a form or payment, kept within what can be bought. */
export function clampExtra(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(maxExtraSeats(), Math.max(0, v)) : 0;
}

export function seatsFor(family: Pick<Family, "extraSeats">): number {
  return config.familySeats + (family.extraSeats ?? 0);
}

/** Places in use. Whoever pays but never asked anything (a son or daughter) takes no place. */
export async function seatsTaken(store: Store, family: Family): Promise<number> {
  const members = await store.countFamilyMembers(family.id);
  if (!family.payerEmail || !isPaying(family)) return members;
  const payer = await store.getUserByEmail(family.payerEmail);
  if (payer?.familyId !== family.id) return members;
  return (await store.listChecks(payer.id, 1)).length === 0 ? members - 1 : members;
}

/**
 * Is this person's bank account debited for the family's running plan? Then they can't leave the
 * family first: from outside they could no longer stop the debits.
 */
export async function paysForFamily(store: Store, user: Pick<User, "familyId" | "email">): Promise<boolean> {
  const family = user.familyId ? await store.getFamily(user.familyId) : null;
  return !!family && (family.status === "active" || family.status === "past_due") && isPayer(family, user);
}

export type SeatResult = { ok: true } | { ok: false; reason: "not_payer" | "not_active" | "max" | "in_use" };

/** Only the person whose bank account it is can change what is debited. */
export function isPayer(family: Pick<Family, "payerEmail">, user: Pick<User, "email">): boolean {
  return !!user.email && user.email === family.payerEmail?.trim().toLowerCase();
}

/** One place more or less on a running plan. The place works at once; the amount changes at the next payment. */
export async function changeExtraSeats(
  deps: { store: Store },
  provider: PaymentProvider,
  user: Pick<User, "id" | "familyId" | "email">,
  delta: 1 | -1,
): Promise<SeatResult> {
  const family = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  if (!family || family.status !== "active" || !isPaying(family)) return { ok: false, reason: "not_active" };
  // The app stores sell the plan for four only.
  if (!isPayer(family, user) || appStoreOf(family)) return { ok: false, reason: "not_payer" };
  const next = (family.extraSeats ?? 0) + delta;
  if (next > maxExtraSeats() || next < 0) return { ok: false, reason: "max" };
  if (delta < 0 && (await seatsTaken(deps.store, family)) > config.familySeats + next) return { ok: false, reason: "in_use" };
  // The bank side first: if that fails, nothing changed here either.
  await provider.setExtraSeats(family, next);
  await deps.store.updateFamily(family.id, { extraSeats: next });
  return { ok: true };
}
