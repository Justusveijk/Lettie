import { config } from "./config";
import { creditsLeft, freeUsedSoFar, personKey } from "./limits";
import type { Store } from "./store/types";
import { todayIn } from "./time";
import type { Check, Family, ScamVerdict, User } from "./types";

/**
 * What is free and what is paid, in one place for WhatsApp and the web app (decided 14 Dec):
 *
 *  Free, in total:     N questions, ever (letters, messages, questions; LETTIE_FREE_CHECKS, default 3),
 *                      shared by the whole family (16 Dec): a family of 6 gets N together, not N each,
 *                      and they don't come back next month.
 *  Always free:        help after being scammed, greetings, HULP, WIS ALLES, unreadable photos.
 *  Paid, separately:   a pack of questions (LETTIE_PACK_QUESTIONS for LETTIE_PACK_EUR_CENTS, default 3
 *                      for €4,99), shared by the family, used once the free ones are gone. Only questions.
 *  Paid (family plan): unlimited questions, reminders, shop checks, reply writing, the bills and
 *                      subscriptions check, the receipts and warranty list, the monthly overview,
 *                      family (up to 6 people) and family alerts.
 *  A taste:            every person may try each paid feature once for free (one reminder, one
 *                      shop check, one written reply, one bills check, one kept receipt, one
 *                      family link), so they see what the plan does.
 *  Free questions also cover tech help and Belgian letters.
 *
 * Counters live on the hashed ledger in limits.ts, so WIS ALLES and a new account give no new
 * free questions or tastes. Tastes count once per person for a year.
 */

export type PaidFeature = "reminder" | "shop" | "family" | "reply" | "bills" | "vault";
const FEATURES: PaidFeature[] = ["reminder", "shop", "family", "reply", "bills", "vault"];
const TASTE_SECONDS = 366 * 24 * 60 * 60;

export interface Entitlement {
  /** Family plan active (or a payment is being retried). */
  paying: boolean;
  /** Free questions in total (shared by the family; they don't come back). */
  freeLimit: number;
  freeUsed: number;
  freeLeft: number;
  /** Separate questions the family bought in packs and hasn't used yet. */
  creditsLeft: number;
  /** Paid features this person may still try once for free. Always true when paying. */
  tasteLeft: Record<PaidFeature, boolean>;
}

type Who = Pick<User, "id" | "phone" | "familyId"> & { email?: string | null };

export function isPaying(family: Pick<Family, "status"> | null | undefined): boolean {
  return family?.status === "active" || family?.status === "past_due";
}

function tasteKey(user: Who, feature: PaidFeature): string {
  return `taste:${feature}:${personKey(user)}`;
}

export async function entitlement(store: Store, user: Who): Promise<Entitlement> {
  const family = user.familyId ? await store.getFamily(user.familyId) : null;
  const paying = isPaying(family);
  const freeLimit = config.freeChecks;
  const freeUsed = Math.min(await freeUsedSoFar(store, user), freeLimit);
  const tasteLeft = Object.fromEntries(
    await Promise.all(FEATURES.map(async (f) => [f, paying || (await store.peekLimit(tasteKey(user, f))) === 0] as const)),
  ) as Record<PaidFeature, boolean>;
  return {
    paying,
    freeLimit,
    freeUsed,
    freeLeft: paying ? freeLimit : Math.max(0, freeLimit - freeUsed),
    creditsLeft: await creditsLeft(store, user.familyId),
    tasteLeft,
  };
}

/** May this person use a paid feature now? Paying: yes. Otherwise uses up the one free taste (atomic). */
export async function claimFeature(store: Store, user: Who, feature: PaidFeature, paying: boolean): Promise<"paid" | "taste" | "no"> {
  if (paying) return "paid";
  const r = await store.hitLimit(tasteKey(user, feature), TASTE_SECONDS, 1);
  return r.allowed ? "taste" : "no";
}

/** Peek without using it (for showing or hiding a button). */
export async function canUseFeature(store: Store, user: Who, feature: PaidFeature, paying: boolean): Promise<boolean> {
  return paying || (await store.peekLimit(tasteKey(user, feature))) === 0;
}

/**
 * A shop check is only known after the analysis. Paying: full answer. Free with the taste left:
 * full answer, counted as the taste. Taste used: a clear scam warning is still given in full
 * (safety is never paywalled); otherwise only the verdict, with what the plan would add.
 */
export async function shopAnswer(store: Store, user: Who, paying: boolean, verdict: ScamVerdict): Promise<"full" | "taste" | "teaser"> {
  const use = await claimFeature(store, user, "shop", paying);
  if (use === "paid") return "full";
  if (use === "taste") return "taste";
  return verdict === "scam_signs" ? "full" : "teaser";
}

/**
 * "I already paid / clicked / gave my code": help after a scam is always free, also past the
 * monthly limit, and needs no AI (fast, the same trusted steps every time).
 */
const AFTERMATH = [
  /\b(al|net|toch|gisteren|vandaag)\b.{0,30}\b(betaald|overgemaakt|ingelogd|geklikt|ingevuld|gegeven|doorgegeven)\b/i,
  /\b(ik ben|we zijn|mijn moeder is|mijn vader is)\b.{0,20}\bopgelicht\b/i,
  /\b(geld (is )?kwijt|rekening (is )?leeggehaald|code (door)?gegeven|pincode gegeven|account (is )?gehackt|gehackt)\b/i,
  /\b(already|just)\b.{0,30}\b(paid|transferred|clicked|logged in|entered|gave)\b/i,
  /\b(i('ve| have)? been|i was|we were)\b.{0,10}\b(scammed|hacked)\b/i,
];
export function isScamAftermath(text: string): boolean {
  return AFTERMATH.some((r) => r.test(text));
}

export interface MonthSummary {
  letters: number;
  scams: number;
  shops: number;
  questions: number;
  replies: number;
  bills: number;
  receipts: number;
  tech: number;
  deadlines: number;
}

/** What Lettie did for this person this month, for the paywall ("Lettie helped you with…"). */
export async function monthSummary(store: Store, userId: string, now = new Date()): Promise<MonthSummary> {
  const month = todayIn(now).slice(0, 7);
  const checks: Check[] = (await store.listChecks(userId, 100)).filter((c) => todayIn(new Date(c.createdAt)).slice(0, 7) === month);
  return {
    letters: checks.filter((c) => c.kind === "letter").length,
    scams: checks.filter((c) => c.kind === "scam_check" && c.verdict && c.verdict !== "no_warning_signs").length,
    shops: checks.filter((c) => c.kind === "shop_check").length,
    questions: checks.filter((c) => c.kind === "question").length,
    replies: checks.filter((c) => c.kind === "reply_writing").length,
    bills: checks.filter((c) => c.kind === "bill_check").length,
    receipts: checks.filter((c) => c.kind === "receipt").length,
    tech: checks.filter((c) => c.kind === "tech_help").length,
    deadlines: checks.filter((c) => !!c.deadline).length,
  };
}
