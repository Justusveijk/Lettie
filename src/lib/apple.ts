import { Environment, SignedDataVerifier, type JWSTransactionDecodedPayload, type ResponseBodyV2DecodedPayload } from "@apple/app-store-server-library";
import { APPLE_ROOT_CA_G3 } from "./apple-root";
import { config } from "./config";
import { applyPaymentEvent, type Deps } from "./engine";
import type { PaymentEvent, PaymentProvider } from "./payments";
import { hasEnded } from "./plan";
import type { BillingInterval, Family, User } from "./types";

/**
 * Paying in the iPhone app. Apple takes the payment; Lettie gets a signed receipt twice: from the
 * phone right after buying, and from Apple's server (also for renewals, refunds and cancelling).
 * Both are only believed when Apple's signature on them is right. No Apple API key is needed.
 *
 * Which family paid travels along as the "app account token": the family's id, set at the purchase.
 * Receipts from Apple's test environment count too: TestFlight and Apple's own reviewers pay there,
 * and only people Justus invites (or Apple) can get such a receipt for this app.
 */

export type AppleTransaction = JWSTransactionDecodedPayload;
export interface AppleNotification {
  type: string;
  subtype?: string;
  transaction: AppleTransaction | null;
}

export interface AppleVerifier {
  transaction(jws: string): Promise<AppleTransaction>;
  notification(payload: string): Promise<AppleNotification>;
}

/** Bought questions, a month, a year: the product ids made in App Store Connect. */
export const appleProducts = () => ({
  month: `${config.appleBundleId}.family.month`,
  year: `${config.appleBundleId}.family.year`,
  pack: `${config.appleBundleId}.questions.pack`,
});

let cached: AppleVerifier | null = null;

export function getAppleVerifier(): AppleVerifier {
  if (cached) return cached;
  const roots = [Buffer.from(APPLE_ROOT_CA_G3, "base64")];
  const verifiers = [new SignedDataVerifier(roots, true, Environment.SANDBOX, config.appleBundleId)];
  // Real payments can only be checked once the app exists in App Store Connect and its number is known.
  const appId = config.appleAppId;
  if (appId) verifiers.unshift(new SignedDataVerifier(roots, true, Environment.PRODUCTION, config.appleBundleId, appId));

  /** Each verifier refuses messages of the other environment, so the first that accepts is right. */
  async function first<T>(read: (v: SignedDataVerifier) => Promise<T>): Promise<T> {
    let error: unknown;
    for (const v of verifiers) {
      try {
        return await read(v);
      } catch (err) {
        error = err;
      }
    }
    throw error;
  }

  cached = {
    transaction: (jws) => first((v) => v.verifyAndDecodeTransaction(jws)),
    notification: (payload) =>
      first(async (v) => {
        const n: ResponseBodyV2DecodedPayload = await v.verifyAndDecodeNotification(payload);
        const signed = n.data?.signedTransactionInfo;
        return { type: String(n.notificationType), subtype: n.subtype, transaction: signed ? await v.verifyAndDecodeTransaction(signed) : null };
      }),
  };
  return cached;
}

// ---------------- what a receipt means ----------------

const REVOKED_SECONDS = 2 * 366 * 24 * 3600;
const revokedKey = (t: AppleTransaction) => `apple:revoked:${t.transactionId}`;

const intervalOf = (t: AppleTransaction): BillingInterval | null =>
  t.productId === appleProducts().month ? "month" : t.productId === appleProducts().year ? "year" : null;
const isPack = (t: AppleTransaction) => t.productId === appleProducts().pack;
const packPaymentId = (t: AppleTransaction) => `apple_${t.transactionId}`;

function eventFor(t: AppleTransaction, family: Family): PaymentEvent {
  if (isPack(t)) {
    const quantity = Math.min(10, Math.max(1, t.quantity ?? 1));
    return {
      type: "credits",
      familyId: family.id,
      paymentId: packPaymentId(t),
      questions: config.packQuestions * quantity,
      amountCents: Math.max(0, Math.round((t.price ?? 0) / 10)), // Apple counts in thousandths
    };
  }
  return {
    type: "activated",
    familyId: family.id,
    subscriptionId: t.originalTransactionId,
    interval: intervalOf(t) ?? "month",
    extraSeats: 0, // the app sells the plan for four; extra people are only on the website
    paidAt: t.purchaseDate ? new Date(t.purchaseDate).toISOString() : undefined,
    paidUntil: t.expiresDate ? new Date(t.expiresDate).toISOString() : undefined,
  };
}

/** Ids from Apple come back in lower case or not, depending on the phone. */
const tokenOf = (t: AppleTransaction) => t.appAccountToken?.toLowerCase() ?? null;

const linkedFamily = async (deps: Deps, t: AppleTransaction) => {
  const f = t.originalTransactionId ? await deps.store.getFamilyByProviderRef({ subscriptionId: t.originalTransactionId }) : null;
  return f?.provider === "apple" ? f : null;
};

/** Starts (or extends) what was bought. One Apple subscription belongs to one family; an old web subscription stops. */
async function apply(deps: Deps, web: PaymentProvider, t: AppleTransaction, family: Family): Promise<void> {
  if (!isPack(t)) {
    const linked = await linkedFamily(deps, t);
    if (linked && linked.id !== family.id) await deps.store.updateFamily(linked.id, { providerSubscriptionId: null });
    // They paid through the bank before (say, after a failed debit): never charge the family twice.
    if (family.provider && family.provider !== "apple") await web.cancel(family);
  }
  await applyPaymentEvent(deps, eventFor(t, family), "apple");
}

// ---------------- from the phone ----------------

export type AppleClaim = { ok: true; kind: "plan" | "pack" } | { ok: false; reason: "invalid" | "ended" | "other_account" };

/** The phone says "this was bought" (or "Aankopen herstellen"). Safe to send again and again. */
export async function claimApplePurchase(deps: Deps, verifier: AppleVerifier, web: PaymentProvider, user: User, jws: string): Promise<AppleClaim> {
  let t: AppleTransaction;
  try {
    t = await verifier.transaction(jws);
  } catch (err) {
    deps.log?.("security_apple_bad_receipt", { error: String(err).slice(0, 120) });
    return { ok: false, reason: "invalid" };
  }
  if (!t.transactionId || (!isPack(t) && !intervalOf(t))) return { ok: false, reason: "invalid" };
  // Money paid back: the old receipt still has a good signature, so it is remembered here.
  if (t.revocationDate || (await deps.store.peekLimit(revokedKey(t))) > 0) return { ok: false, reason: "ended" };
  const mine = user.familyId ? await deps.store.getFamily(user.familyId) : null;
  if (!mine) return { ok: false, reason: "other_account" };
  const token = tokenOf(t);

  if (isPack(t)) {
    // Only for the family it was bought for: otherwise one receipt could fill many accounts.
    if (token !== mine.id) return { ok: false, reason: "other_account" };
    await apply(deps, web, t, mine);
    return { ok: true, kind: "pack" };
  }

  const now = deps.now?.() ?? new Date();
  if (!t.expiresDate || t.expiresDate <= now.getTime()) return { ok: false, reason: "ended" };
  for (const owner of [await linkedFamily(deps, t), token ? await deps.store.getFamily(token) : null]) {
    if (owner && owner.id !== mine.id && !hasEnded(owner, now)) return { ok: false, reason: "other_account" };
  }
  // Already known, also when they have since cancelled in the App Store: nothing to do.
  const known = mine.provider === "apple" && mine.providerSubscriptionId === t.originalTransactionId;
  if (known && mine.paidUntil && new Date(mine.paidUntil).getTime() >= t.expiresDate) return { ok: true, kind: "plan" };
  if (user.email && user.email !== mine.payerEmail) await deps.store.updateFamily(mine.id, { payerEmail: user.email });
  await apply(deps, web, t, { ...mine, payerEmail: user.email ?? mine.payerEmail });
  return { ok: true, kind: "plan" };
}

// ---------------- from Apple's server ----------------

/** App Store Server Notifications (version 2). Throws when the signature is wrong. */
export async function handleAppleNotification(deps: Deps, verifier: AppleVerifier, web: PaymentProvider, payload: string): Promise<void> {
  const { type, subtype, transaction: t } = await verifier.notification(payload);
  deps.log?.("apple_notification", { type, subtype });
  if (!t?.transactionId || (!isPack(t) && !intervalOf(t))) return;

  // Also when the family is gone: a paid-back receipt may never be used again.
  if (type === "REFUND" || type === "REVOKE") await deps.store.hitLimit(revokedKey(t), REVOKED_SECONDS, 1);
  if (type === "REFUND_REVERSED") await deps.store.refundLimit(revokedKey(t));

  const token = tokenOf(t);
  const linked = await linkedFamily(deps, t);
  const now = deps.now?.() ?? new Date();
  const family = linked && !hasEnded(linked, now) ? linked : ((token ? await deps.store.getFamily(token) : null) ?? linked);
  if (!family) {
    deps.log?.("payment_family_not_found", { type });
    return;
  }

  if (isPack(t)) {
    if (type === "ONE_TIME_CHARGE" || type === "REFUND_REVERSED") await apply(deps, web, t, family);
    if (type === "REFUND" || type === "REVOKE") await applyPaymentEvent(deps, { type: "credits_refunded", paymentId: packPaymentId(t) }, "apple");
    return;
  }

  const good =
    ["SUBSCRIBED", "DID_RENEW", "OFFER_REDEEMED", "RENEWAL_EXTENDED", "REFUND_REVERSED"].includes(type) ||
    (type === "DID_CHANGE_RENEWAL_PREF" && subtype === "UPGRADE") ||
    (type === "DID_CHANGE_RENEWAL_STATUS" && subtype === "AUTO_RENEW_ENABLED");
  if (good) {
    // A late repeat about a period that is already over starts nothing.
    if (!t.expiresDate || t.expiresDate <= now.getTime()) return;
    if ((await deps.store.peekLimit(revokedKey(t))) > 0) return;
    await apply(deps, web, t, family);
    return;
  }

  // Bad news only counts for the running Apple plan, and only about its latest period: Apple
  // repeats messages, and not always in order.
  if (family.provider !== "apple" || family.providerSubscriptionId !== t.originalTransactionId) return;
  if (t.expiresDate && family.paidUntil && t.expiresDate < new Date(family.paidUntil).getTime()) return;
  if (type === "DID_FAIL_TO_RENEW") {
    await applyPaymentEvent(deps, { type: "past_due", familyId: family.id }, "apple");
  } else if (type === "EXPIRED" || type === "GRACE_PERIOD_EXPIRED" || (type === "DID_CHANGE_RENEWAL_STATUS" && subtype === "AUTO_RENEW_DISABLED")) {
    await applyPaymentEvent(deps, { type: "cancelled", familyId: family.id }, "apple");
  } else if (type === "REFUND" || type === "REVOKE") {
    await applyPaymentEvent(deps, { type: "refunded", familyId: family.id }, "apple");
  }
}
