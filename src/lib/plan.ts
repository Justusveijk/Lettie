import { appStoreOf } from "./app-stores";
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
 *                      family (4 people, more for a small extra charge) and family alerts.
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
  /** Family plan active, in its grace period after a failed payment, or cancelled but still paid for. */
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

/**
 * Does this family have the plan right now? Active: yes. After a failed payment: for the grace
 * period only. Cancelled: until the end of what was paid for.
 */
export function isPaying(family: Pick<Family, "status" | "pastDueSince" | "paidUntil" | "provider"> | null | undefined, now = new Date()): boolean {
  if (!family) return false;
  // The app store tells us when a plan ends. If that message ever gets lost, the plan still stops by itself.
  if (family.status === "active" && appStoreOf(family) && family.paidUntil) return now.getTime() <= graceEnds(family.paidUntil).getTime();
  if (family.status === "active") return true;
  if (family.status === "past_due") return !!family.pastDueSince && now.getTime() <= graceEnds(family.pastDueSince).getTime();
  if (family.status === "cancelled") return !!family.paidUntil && now.getTime() <= new Date(family.paidUntil).getTime();
  return false;
}

export function graceEnds(pastDueSince: string): Date {
  return new Date(new Date(pastDueSince).getTime() + config.graceDays * 24 * 3600 * 1000);
}

/**
 * Is this family's plan running through another way of paying? A message from a store may not replace
 * it: the buyer may have left the family since. Only the phone of a signed-in member may (the claim).
 */
export function runsElsewhere(family: Pick<Family, "status" | "pastDueSince" | "paidUntil" | "provider">, store: "apple" | "google", now = new Date()): boolean {
  return !!family.provider && family.provider !== store && family.status !== "cancelled" && isPaying(family, now);
}

/** A cancelled plan whose paid time is over: people in it start fresh. */
export function hasEnded(family: Pick<Family, "status" | "pastDueSince" | "paidUntil" | "provider">, now = new Date()): boolean {
  return family.status === "cancelled" && !isPaying(family, now);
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
  /\b(i('ve| have)? been|i was|we were|got|(mum|mom|mother|dad|father|husband|wife) (was|has been))\b.{0,10}\b(scammed|hacked)\b/i,
  /\bi(?:'ve| have)? (?:clicked (?:on )?(?:the|that|a|their) link|(?:gave|given|sent|told) (?:them|him|her|someone) (?:(?:my|the|a) )?(?:[\w]+ ){0,2}(?:code|codes|pin|password|card|details|login|money))\b/i,
  /\bfell for (?:a|the|this) scam\b/i,
];
/** Their own WhatsApp was taken over: that needs other steps than a payment (get the intruder out, warn the family). */
const WHATSAPP = /\bwhats? ?app\b|\bwhatsapp|\bapp-?account\b/i;
const TAKEN_OVER = /\b(gehackt|overgenomen|gekaapt|gestolen|hacked|hijacked|stolen|taken over|took over)\b/i;
const OWN =
  /\b(mijn|m'n|onze|my|our)( [\p{L}]+['’]?s)? (whats? ?app|app-?account)|\bwhats? ?app(-?account)? (van|of) (mij\b|(mijn|my) (moeder|vader|man|vrouw|oma|opa|mum|mom|mother|dad|father|husband|wife|gran))|\b(ik ben|ben ik|i was|i am|i'm|am i|i've been|i got)\b.{0,12}\b(gehackt|hacked)\b/iu;
/** Messages go out in their name, whatever they call it. */
const SENT_IN_MY_NAME = [
  /\b(berichten|berichtjes|appjes|app'?jes)\b[^.?!\n]{0,40}\b(vanuit|vanaf|namens) (mij|mijn (nummer|naam|account|whats? ?app))\b/i,
  /\b(berichten|berichtjes|appjes|app'?jes)\b[^.?!\n]{0,10}\bvan mij\b[^\n]{0,30}\b(niet|nooit)\b[^\n]{0,15}\b(ge|ver)?stuurd?e?\b/i,
  /\b(messages|texts)\b[^.?!\n]{0,30}\bfrom (me|my (number|account|name|whats? ?app))\b[^\n]{0,60}\b(sent|send|asking)\b/i,
];
/** The "vote for my friend's daughter" trick: the code they typed in links the scammer's computer to their WhatsApp. */
const GAVE_CODE = /\bcodes?\b.{0,20}\b(ingevuld|ingetypt|gegeven|doorgegeven|doorgestuurd)\b|\b(gave|given|entered|typed|sent)\b.{0,30}\bcodes?\b/i;
const VOTED = /\b(gestemd|voted)\b/i;
const TAPPED = /\b(geklikt|getikt|ingevuld|clicked|tapped|entered|filled in)\b/i;
/** A pasted message ("my WhatsApp was hacked, this is my new number, can you pay...") or a question about preventing it: for the AI to judge. */
const NOT_A_CRY_FOR_HELP = /https?:|\bnieuwe? (nummer|telefoonnummer)\b|\bnew (phone )?number\b|\b(kun|kan|zou) (je|jij|u)\b[^\n]{0,40}\b(overmaken|voorschieten|lenen|betalen|helpen met)\b|\b(can|could) you\b[^\n]{0,40}\b(send|transfer|lend|pay)\b|\b(voorkom|voorkomen|beveilig|beveiligen|prevent|protect|avoid)\b/i;

const MONEY_GONE = /\b(ik|we|i|i've|i have|we've) (heb |hebben |have )?(al |net |already |just )?[^.?!\n]{0,30}\b(betaald|overgemaakt|paid|transferred)\b|\b(geld (is )?kwijt|leeggehaald)\b/i;

/** Which help someone needs right away. null: an ordinary question for the AI. */
export function urgentHelp(text: string): "scam" | "whatsapp" | "both" | null {
  const onWhatsApp = WHATSAPP.test(text);
  const pasted = NOT_A_CRY_FOR_HELP.test(text);
  const hacked = !pasted && ((onWhatsApp && TAKEN_OVER.test(text) && OWN.test(text)) || SENT_IN_MY_NAME.some((r) => r.test(text)));
  const letIn = !pasted && ((GAVE_CODE.test(text) && (onWhatsApp || VOTED.test(text))) || (VOTED.test(text) && TAPPED.test(text)));
  // "Hacked" on its own also matches AFTERMATH, so look for the money apart from that word.
  const paid = MONEY_GONE.test(text);
  if (hacked || letIn) return paid ? "both" : "whatsapp";
  // Someone else's WhatsApp ("is my friend hacked? she asks for money"): the AI looks at the message.
  const rest = onWhatsApp ? text.replace(new RegExp(TAKEN_OVER, "gi"), " ") : text;
  return AFTERMATH.some((r) => r.test(rest)) ? "scam" : null;
}

export function isScamAftermath(text: string): boolean {
  return urgentHelp(text) !== null;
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
